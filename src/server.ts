import express from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseSource } from './parsers';
import { retrieve } from './retrieval';
import { sampleSubject } from './seed';
import { studyProvider } from './provider';
import {
  createQuestions,
  difficulties,
  formats,
  grade,
  updateMastery,
  weakChunks,
} from './exam';
import { generateVisual, visualKinds } from './visuals';
import type { Question, Source, Subject } from './types';

type Feedback = ReturnType<typeof updateMastery> & {
  correct: boolean;
  answer: string;
  rubric: string;
  citation: Question['citation'];
};
interface Workspace {
  subjects: Subject[];
  questions: Record<
    string,
    { subjectId: string; question: Question; feedback?: Feedback }
  >;
}

export function createApp(dbPath: string) {
  const db = new DatabaseSync(dbPath);
  db.exec(
    'PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, payload TEXT NOT NULL)',
  );
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  const read = (id: string): Workspace => {
    const row = db.prepare('SELECT payload FROM workspaces WHERE id=?').get(id);
    return row
      ? JSON.parse(String(row.payload))
      : { subjects: [], questions: {} };
  };
  const mutate = <T>(id: string, action: (state: Workspace) => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const state = read(id),
        result = action(state);
      db.prepare(
        'INSERT INTO workspaces VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
      ).run(id, JSON.stringify(state));
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };
  function subject(state: Workspace, id: string) {
    const match = state.subjects.find((item) => item.id === id);
    if (!match)
      throw Object.assign(new Error('Subject not found.'), { status: 404 });
    return match;
  }
  const cookieId = (res: express.Response): string => res.locals.workspace;
  app.use('/api', (req, res, next) => {
    const cookie = req.headers.cookie?.match(
      /(?:^|;\s*)slideforge=([a-f0-9-]{36})(?:;|$)/,
    )?.[1];
    res.locals.workspace = cookie || randomUUID();
    if (!cookie)
      res.cookie('slideforge', res.locals.workspace, {
        httpOnly: true,
        sameSite: 'lax',
        secure: req.secure || req.get('x-forwarded-proto') === 'https',
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
    next();
  });
  app.get('/api/subjects', (_req, res) =>
    res.json(read(cookieId(res)).subjects),
  );
  app.post('/api/subjects', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!req.body?.sample && (!name || name.length > 80))
      throw new Error('Enter a subject name of 1–80 characters.');
    res.status(201).json(
      mutate(cookieId(res), (state) => {
        const next: Subject = req.body.sample
          ? sampleSubject()
          : { id: randomUUID(), name, sources: [], mastery: {} };
        const existing = state.subjects.find(
          (subject) => subject.id === next.id,
        );
        if (existing) return existing;
        state.subjects.push(next);
        return next;
      }),
    );
  });
  app.delete('/api/subjects/:id', (req, res) => {
    mutate(cookieId(res), (state) => {
      subject(state, req.params.id);
      state.subjects = state.subjects.filter(
        (item) => item.id !== req.params.id,
      );
      for (const [id, entry] of Object.entries(state.questions))
        if (entry.subjectId === req.params.id) delete state.questions[id];
    });
    res.sendStatus(204);
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024, files: 6 },
  });
  app.post('/api/preview-source', upload.single('file'), async (req, res) => {
    if (!req.file) throw new Error('Choose a source file to preview.');
    const source = await parseSource(req.file.originalname, req.file.buffer);
    res.json({ ...source, chunks: source.chunks.slice(0, 5) });
  });
  app.post(
    '/api/subjects/:id/upload',
    upload.array('files', 6),
    async (req, res) => {
      const files = req.files as Express.Multer.File[];
      if (!files?.length) throw new Error('Choose at least one file.');
      subject(read(cookieId(res)), String(req.params.id));
      const sources: Source[] = [];
      for (const file of files)
        sources.push(await parseSource(file.originalname, file.buffer));
      res.json(
        mutate(cookieId(res), (state) => {
          const current = subject(state, String(req.params.id));
          current.sources.push(...sources);
          return current;
        }),
      );
    },
  );
  app.post('/api/subjects/:id/explain', async (req, res) => {
    const current = subject(read(cookieId(res)), req.params.id),
      query = String(req.body?.query || '').slice(0, 500);
    res.json(
      await studyProvider().explain(
        query,
        retrieve(current, query, req.body?.sourceId),
      ),
    );
  });
  app.post('/api/subjects/:id/visual', (req, res) => {
    const current = subject(read(cookieId(res)), req.params.id);
    const { kind, sourceId } = req.body,
      query = String(req.body.query || '').slice(0, 500);
    if (!visualKinds.includes(kind))
      throw new Error('Choose a valid visual format.');
    const overview = /\b(syllabus|breakdown)\b/i.test(query);
    res.json(
      generateVisual(
        kind,
        overview
          ? current.sources.flatMap((file) => file.chunks)
          : retrieve(current, query, sourceId),
        overview,
      ),
    );
  });
  app.post('/api/subjects/:id/exam', (req, res) => {
    const { format, difficulty, weak, sourceId } = req.body;
    if (!formats.includes(format) || !difficulties.includes(difficulty))
      throw new Error('Choose a valid question format and difficulty.');
    res.json(
      mutate(cookieId(res), (state) => {
        const current = subject(state, req.params.id);
        const chunks = current.sources.flatMap((source) => source.chunks);
        const selected = sourceId
          ? chunks.filter((chunk) => chunk.id === sourceId)
          : weak
            ? weakChunks(current, chunks)
            : chunks;
        const questions = createQuestions(selected, format, difficulty);
        if (!questions.length)
          throw new Error(
            'Add study material with complete statements before starting a quiz.',
          );
        for (const question of questions)
          state.questions[question.id] = { subjectId: current.id, question };
        return questions.map(({ answer, rubric, ...question }) => question);
      }),
    );
  });
  app.post('/api/subjects/:id/grade', (req, res) => {
    res.json(
      mutate(cookieId(res), (state) => {
        const current = subject(state, req.params.id),
          entry = state.questions[String(req.body?.questionId)];
        if (!entry || entry.subjectId !== current.id)
          throw Object.assign(new Error('Question not found.'), {
            status: 404,
          });
        if (entry.feedback) return entry.feedback;
        const response = String(req.body?.response || '').trim();
        if (!response || response.length > 1000)
          throw new Error('Enter an answer of 1–1000 characters.');
        const correct = grade(entry.question, response);
        const { answer, rubric, citation } = entry.question;
        entry.feedback = {
          correct,
          answer,
          rubric,
          citation,
          ...updateMastery(current, citation.heading, correct),
        };
        return entry.feedback;
      }),
    );
  });
  app.use('/api', (_req, res) =>
    res.status(404).json({ error: 'Endpoint not found.' }),
  );
  app.use(
    (
      error: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res
        .status(error.status || 400)
        .json({ error: error.message || 'Something went wrong.' });
    },
  );
  return app;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(import.meta.filename)
) {
  const data = resolve(process.env.SLIDEFORGE_DATA_DIR || 'data');
  mkdirSync(data, { recursive: true });
  const app = createApp(resolve(data, 'study.sqlite'));
  if (existsSync('dist/index.html') && process.env.SLIDEFORGE_DEV !== '1') {
    app.use(express.static('dist'));
    app.get(['/', '/app'], (_req, res) =>
      res.sendFile(resolve('dist/index.html')),
    );
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, allowedHosts: true },
    });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', (error?: Error) => {
    if (error) throw error;
    console.log(`SlideForge Study listening on port ${port}`);
  });
}
