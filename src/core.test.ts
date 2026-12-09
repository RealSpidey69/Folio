import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createApp } from './server';
import { chunkUnits, retrieve, citationLabel } from './retrieval';
import { updateMastery, weakChunks } from './exam';
import { generateVisual } from './visuals';
import { parseSource } from './parsers';
import { sampleSubject } from './seed';

test('chunking preserves file metadata, ordering and exact snippets', () => {
  const text = 'A process waits for an event. '.repeat(120).trim();
  const chunks = chunkUnits(
    'lecture.pptx',
    'pptx',
    [{ heading: 'Waiting', number: 14, text }],
    'file',
  );
  assert.ok(chunks.length > 1);
  assert.ok(
    chunks.every(
      (chunk) => text.includes(chunk.text) && chunk.heading === 'Waiting',
    ),
  );
  assert.equal(new Set(chunks.map((chunk) => chunk.id)).size, chunks.length);
  assert.equal(chunks[0].fileName, 'lecture.pptx');
  assert.equal(citationLabel(chunks[0]), 'Slide 14');
  assert.equal(retrieve(sampleSubject(), 'lunar geochemistry').length, 0);
});

test('mastery is cumulative and weak topics rank first', () => {
  const subject = sampleSubject();
  assert.deepEqual(updateMastery(subject, 'Process states', true), {
    score: 100,
    delta: 100,
  });
  assert.deepEqual(updateMastery(subject, 'Process states', false), {
    score: 50,
    delta: -50,
  });
  assert.equal(
    weakChunks(subject, subject.sources[0].chunks).at(-1)?.heading,
    'Process states',
  );
});

test('real PDF, PPTX, and Markdown fixtures preserve source metadata', async () => {
  const parse = async (name: string) =>
    parseSource(name, await readFile('fixtures/' + name));
  const [pdf, pptx, notes] = await Promise.all([
    parse('scheduling-lab.pdf'),
    parse('process-management.pptx'),
    parse('operating-systems.md'),
  ]);
  assert.equal(pdf.units, 2);
  assert.equal(pdf.chunks[1].pageOrSlideNumber, 2);
  assert.match(pdf.chunks[0].text, /Job A: 8 ms/);
  assert.equal(pptx.units, 2);
  assert.equal(pptx.chunks[0].heading, 'Process states');
  assert.match(
    pptx.chunks[0].text,
    /The Ready queue holds processes eligible to run/,
  );
  assert.equal(notes.chunks[1].heading, 'Scheduling metrics');
  const chart = generateVisual('bar', [pdf.chunks[0]]);
  assert.deepEqual(chart.spec, [
    { label: 'Job A (ms)', value: 8 },
    { label: 'Job B (ms)', value: 11 },
    { label: 'Job C (ms)', value: 15 },
  ]);
  assert.match(
    String(generateVisual('sequenceDiagram', [pptx.chunks[0]]).spec),
    /sequenceDiagram/,
  );
});

test('API supports upload, evidence inspection, visual rendering data, grading, retry and deletion', async (t) => {
  const server = createApp(':memory:').listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  if (typeof address !== 'object' || !address)
    throw new Error('Server did not bind.');
  const base = `http://127.0.0.1:${address.port}/api`;
  let cookie = '';
  async function request(path: string, method = 'GET', body?: object) {
    const form = body instanceof FormData;
    const result = await fetch(base + path, {
      method,
      headers: {
        cookie,
        ...(body && !form ? { 'Content-Type': 'application/json' } : {}),
      },
      body: form ? body : body ? JSON.stringify(body) : undefined,
    });
    if (!cookie) cookie = result.headers.get('set-cookie')?.split(';')[0] || '';
    return result;
  }
  assert.deepEqual(await (await request('/subjects')).json(), []);
  const creation = await request('/subjects', 'POST', { name: 'OS lab' });
  assert.equal(creation.status, 201);
  const subject = await creation.json();
  const path = '/subjects/' + subject.id;
  const upload = new FormData();
  upload.append(
    'files',
    new Blob([await readFile('fixtures/operating-systems.md')]),
    'operating-systems.md',
  );
  const uploaded = await request(path + '/upload', 'POST', upload);
  assert.equal(uploaded.status, 200);
  const source = (await uploaded.json()).sources[0].chunks[0];
  const explanation = await (
    await request(path + '/explain', 'POST', {
      query: 'process states',
      sourceId: source.id,
    })
  ).json();
  assert.deepEqual(explanation.sections[0].citation, source);
  const missing = await (
    await request(path + '/explain', 'POST', { query: 'lunar geochemistry' })
  ).json();
  assert.match(missing.notice, /not found/);
  const visual = await (
    await request(path + '/visual', 'POST', {
      kind: 'stateDiagram-v2',
      sourceId: source.id,
    })
  ).json();
  assert.match(visual.spec, /Waiting --> Ready/);
  const questions = await (
    await request(path + '/exam', 'POST', {
      format: 'Concept/Error Check',
      difficulty: 'Foundational',
      sourceId: source.id,
    })
  ).json();
  assert.equal(questions.length, 1);
  assert.equal('answer' in questions[0], false);
  const answer = { questionId: questions[0].id, response: 'Contains an error' };
  const grade = await (await request(path + '/grade', 'POST', answer)).json();
  assert.equal(grade.correct, true);
  assert.equal(grade.score, 100);
  assert.deepEqual(grade.citation, source);
  assert.deepEqual(
    await (await request(path + '/grade', 'POST', answer)).json(),
    grade,
  );
  assert.deepEqual(
    (await (await request('/subjects')).json())[0].mastery['Process states'],
    { correct: 1, total: 1 },
  );
  assert.deepEqual(await (await fetch(base + '/subjects')).json(), []);
  assert.equal((await request(path, 'DELETE')).status, 204);
});
