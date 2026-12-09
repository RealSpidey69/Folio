import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { chunkUnits } from '../retrieval';
import type { Source, SourceType } from '../types';

interface Unit {
  heading: string;
  text: string;
  number?: number;
}
const xml = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  processEntities: false,
});
type Node = Record<string, unknown>;
function descendants(nodes: Node[], key: string): Node[][] {
  return nodes.flatMap((node) =>
    Object.entries(node).flatMap(([name, value]) =>
      Array.isArray(value)
        ? name === key
          ? [value]
          : descendants(value, key)
        : [],
    ),
  );
}
function slideText(content: string) {
  return descendants(xml.parse(content), 'p')
    .map((p) =>
      descendants(p, 't')
        .map((t) => t.map((node) => String(node['#text'] ?? '')).join(''))
        .join(''),
    )
    .filter(Boolean);
}
async function pptx(bytes: Buffer): Promise<Unit[]> {
  const zip = await JSZip.loadAsync(bytes);
  const slides = Object.keys(zip.files).filter((path) =>
    /^ppt\/slides\/slide\d+\.xml$/.test(path),
  );
  if (slides.length > 500) throw new Error('Decks are limited to 500 slides.');
  const presentation = await zip.file('ppt/presentation.xml')?.async('string');
  const rel = await zip
    .file('ppt/_rels/presentation.xml.rels')
    ?.async('string');
  const attributes = (tag: string) =>
    Object.fromEntries(
      [...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map((match) => [
        match[1],
        match[2],
      ]),
    );
  const relationships = new Map(
    [...(rel || '').matchAll(/<Relationship\b[^>]+>/g)].map((match) => {
      const a = attributes(match[0]);
      return [a.Id, a.Target];
    }),
  );
  const ordered = [...(presentation || '').matchAll(/<(?:\w+:)?sldId\b[^>]+>/g)]
    .map((match) => relationships.get(attributes(match[0])['r:id']))
    .map((path) => (path?.startsWith('/') ? path.slice(1) : 'ppt/' + path))
    .filter((path) => slides.includes(path));
  const paths =
    ordered.length === slides.length
      ? ordered
      : slides.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const units: Unit[] = [];
  for (const [index, path] of paths.entries()) {
    const slide = await zip.file(path)!.async('string');
    const lines = slideText(slide);
    const slideName = path.split('/').at(-1);
    const slideRels = await zip
      .file(`ppt/slides/_rels/${slideName}.rels`)
      ?.async('string');
    const noteRel = [...(slideRels || '').matchAll(/<Relationship\b[^>]+>/g)]
      .map((match) => attributes(match[0]))
      .find((a) => a.Type?.endsWith('/notesSlide'));
    const noteName = noteRel?.Target?.split('/').at(-1);
    const notes =
      noteName && /^notesSlide\d+\.xml$/.test(noteName)
        ? await zip.file('ppt/notesSlides/' + noteName)?.async('string')
        : undefined;
    const noteBody = notes
      ? descendants(xml.parse(notes), 'sp')
          .filter((shape) =>
            descendants(shape, 'nvSpPr').some((nv) =>
              descendants(nv, 'nvPr').some((props) =>
                props.some(
                  (node) =>
                    (node[':@'] as Record<string, string> | undefined)?.[
                      '@_type'
                    ] === 'body',
                ),
              ),
            ),
          )
          .flatMap((shape) =>
            descendants(shape, 'p')
              .map((p) =>
                descendants(p, 't')
                  .map((t) =>
                    t.map((node) => String(node['#text'] ?? '')).join(''),
                  )
                  .join(''),
              )
              .filter(Boolean),
          )
      : [];
    units.push({
      heading: lines[0] || `Slide ${index + 1}`,
      text: [
        ...lines,
        ...(noteBody.length ? ['Speaker notes', ...noteBody] : []),
      ].join('\n'),
    });
  }
  return units;
}
async function pdf(bytes: Buffer): Promise<Unit[]> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: true,
  });
  try {
    const document = await task.promise;
    if (document.numPages > 500)
      throw new Error('PDFs are limited to 500 pages.');
    const units: Unit[] = [];
    for (let page = 1; page <= document.numPages; page++) {
      const content = await (await document.getPage(page)).getTextContent();
      const text = content.items
        .map((item) =>
          'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '',
        )
        .join('')
        .trim();
      units.push({
        heading: text.split('\n')[0]?.slice(0, 100) || `Page ${page}`,
        text,
      });
    }
    return units;
  } finally {
    await task.destroy();
  }
}
function textUnits(bytes: Buffer, markdown: boolean): Unit[] {
  const units: Unit[] = [];
  let heading = 'Notes',
    lines: string[] = [];
  for (const line of bytes
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)) {
    const title = markdown ? line.match(/^#{1,6}\s+(.+)$/) : null;
    if (title) {
      if (lines.join('').trim())
        units.push({ heading, text: lines.join('\n') });
      heading = title[1];
      lines = [];
    } else lines.push(line);
  }
  if (lines.join('').trim()) units.push({ heading, text: lines.join('\n') });
  return units;
}
async function legacyPowerPoint(bytes: Buffer): Promise<Unit[]> {
  const directory = await mkdtemp(join(tmpdir(), 'slideforge-'));
  try {
    const input = join(directory, 'deck.ppt');
    await writeFile(input, bytes);
    await promisify(execFile)(
      'libreoffice',
      [
        `-env:UserInstallation=file://${join(directory, 'profile')}`,
        '--headless',
        '--convert-to',
        'pptx',
        '--outdir',
        directory,
        input,
      ],
      { timeout: 30_000 },
    );
    const { readFile } = await import('node:fs/promises');
    return await pptx(await readFile(join(directory, 'deck.pptx')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new Error(
        'Legacy PPT requires LibreOffice on the server. Save the deck as PPTX and upload it again.',
      );
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
export async function parseSource(
  fileName: string,
  bytes: Buffer,
): Promise<Source> {
  const type = fileName.split('.').at(-1)?.toLowerCase() as SourceType;
  if (!['pdf', 'ppt', 'pptx', 'md', 'txt'].includes(type))
    throw new Error('Choose a PDF, PPTX, PPT, Markdown or text file.');
  const units =
    type === 'pptx'
      ? await pptx(bytes)
      : type === 'ppt'
        ? await legacyPowerPoint(bytes)
        : type === 'pdf'
          ? await pdf(bytes)
          : textUnits(bytes, type === 'md');
  const id = randomUUID(),
    chunks = chunkUnits(fileName, type, units, id);
  if (!chunks.length)
    throw new Error(
      'No readable text was found. Scanned PDFs need OCR before upload.',
    );
  return { id, name: fileName, type, units: units.length, chunks };
}
