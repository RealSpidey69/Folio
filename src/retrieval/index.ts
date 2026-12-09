import type { Chunk, SourceType, Subject } from '../types';
const stop = new Set(
  'a an the is are was were how what why when where do does for from of with about and or to in on it me explain describe can you please give create show draw map diagram chart flowchart sequence state mindmap compare bar pie comparison visual syllabus breakdown'.split(
    ' ',
  ),
);
export function terms(text: string) {
  return [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(
        (word) => word.length > 1 && !stop.has(word),
      ),
    ),
  ];
}
export function chunkUnits(
  fileName: string,
  sourceType: SourceType,
  units: { heading: string; text: string; number?: number }[],
  id: string,
): Chunk[] {
  return units.flatMap((unit, index) => {
    const parts =
      unit.text.trim().match(/[\s\S]{1,1100}(?:\s|$)|[\s\S]{1,1100}/g) || [];
    return parts.map((text, part) => ({
      id: `${id}-${index}-${part}`,
      fileName,
      sourceType,
      pageOrSlideNumber: unit.number ?? index + 1,
      heading: unit.heading,
      text: text.trim(),
    }));
  });
}
export function retrieve(subject: Subject, query: string, sourceId?: string) {
  const chunks = subject.sources.flatMap((source) => source.chunks);
  if (sourceId) return chunks.filter((chunk) => chunk.id === sourceId);
  const words = terms(query);
  if (!words.length) return [];
  return chunks
    .map((chunk) => {
      const title = new Set(terms(chunk.heading)),
        body = new Set(terms(chunk.text));
      const covered = words.filter(
        (word) => title.has(word) || body.has(word),
      ).length;
      return {
        chunk,
        covered,
        score: words.reduce(
          (score, word) =>
            score + (title.has(word) ? 4 : 0) + (body.has(word) ? 1 : 0),
          0,
        ),
      };
    })
    .filter(
      (item) => item.covered >= Math.max(1, Math.ceil(words.length * 0.67)),
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((item) => item.chunk);
}
export function sentences(text: string) {
  return (text.match(/[^.!?\n]+(?:[.!?]+|$)/gm) || [])
    .map((line) => line.trim())
    .filter(Boolean);
}
export function citationLabel(chunk: Chunk) {
  const unit = ['ppt', 'pptx'].includes(chunk.sourceType)
    ? 'Slide'
    : chunk.sourceType === 'pdf'
      ? 'Page'
      : 'Section';
  return `${unit} ${String(chunk.pageOrSlideNumber).padStart(2, '0')}`;
}
