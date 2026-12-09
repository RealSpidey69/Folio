import { sentences } from '../retrieval';
import type { Chunk, DiagramKind, Visual } from '../types';
import { processDiagram, processExcerpt } from '../seed';

const clean = (s: string) =>
  s
    .replace(/[^\p{L}\p{N} ,./-]/gu, '')
    .trim()
    .slice(0, 155);
export const visualKinds: DiagramKind[] = [
  'flowchart',
  'sequenceDiagram',
  'stateDiagram-v2',
  'mindmap',
  'bar',
  'pie',
  'comparison',
];
export function generateVisual(
  kind: DiagramKind,
  citations: Chunk[],
  overview = false,
): Visual {
  if (!citations.length)
    throw new Error('No matching source material was found for this visual.');
  if (kind === 'bar' || kind === 'pie' || kind === 'comparison') {
    const values = new Map<string, number>();
    for (const chunk of citations) {
      if (!overview) {
        for (const match of chunk.text.matchAll(
          /([\p{L}][\p{L}0-9 -]{0,32}):\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Z%]+)?/gu,
        )) {
          const label = clean(match[1]) + (match[3] ? ` (${match[3]})` : '');
          values.set(label, Number(match[2]));
        }
      }
    }
    if (overview) {
      const units = new Set<string>();
      for (const chunk of citations) {
        const unit = JSON.stringify([
          chunk.fileName,
          chunk.pageOrSlideNumber,
          chunk.heading,
        ]);
        if (units.has(unit)) continue;
        units.add(unit);
        values.set(chunk.heading, (values.get(chunk.heading) || 0) + 1);
      }
    }
    const spec = [...values]
      .slice(0, 20)
      .map(([label, value]) => ({ label, value }));
    if (!spec.length)
      throw new Error(
        'No labeled numbers were found. Use a syllabus breakdown to chart the number of source units per topic.',
      );
    if (
      kind === 'pie' &&
      (spec.some((item) => item.value < 0) ||
        !spec.some((item) => item.value > 0))
    )
      throw new Error(
        'A pie chart needs nonnegative values and a positive total.',
      );
    return { kind: 'chart', chart: kind, spec, citations };
  }
  const text = citations.map((chunk) => chunk.text).join('\n');
  const transitions = sentences(text).flatMap((line) => {
    const match = line.match(
      /\bfrom\s+([\w -]+?)\s+to\s+([\w -]+?)(?:\s+(?:when|if|after|on)\s+([^.!?]+)|[.!?]|$)/i,
    );
    return match
      ? [[clean(match[1]), clean(match[2]), clean(match[3] || '')]]
      : [];
  });
  const nodes = new Map<string, string>();
  const node = (label: string) => {
    if (!nodes.has(label)) nodes.set(label, `N${nodes.size}`);
    return nodes.get(label)!;
  };
  let spec: string;
  if (kind === 'stateDiagram-v2' && text.includes(processExcerpt))
    spec = processDiagram;
  else if (kind === 'stateDiagram-v2' || kind === 'sequenceDiagram') {
    if (!transitions.length)
      throw new Error(
        'The source does not describe explicit from/to transitions for this diagram. Try a concept map.',
      );
    for (const [from, to] of transitions) {
      node(from);
      node(to);
    }
    if (kind === 'sequenceDiagram')
      spec = [
        kind,
        ...[...nodes].map(([label, id]) => `participant ${id} as ${label}`),
        ...transitions.map(
          ([from, to, label]) =>
            `${node(from)}->>${node(to)}: ${label || 'transition'}`,
        ),
      ].join('\n');
    else
      spec = [
        kind,
        ...[...nodes].map(([label, id]) => `state "${label}" as ${id}`),
        ...transitions.map(
          ([from, to, label]) =>
            `${node(from)} --> ${node(to)}${label ? ': ' + label : ''}`,
        ),
      ].join('\n');
  } else if (kind === 'flowchart' && transitions.length) {
    for (const [from, to] of transitions) {
      node(from);
      node(to);
    }
    spec = [
      'flowchart LR',
      ...[...nodes].map(([label, id]) => `${id}["${label}"]`),
      ...transitions.map(
        ([from, to, label]) =>
          `${node(from)} -->${label ? '|' + label + '|' : ''} ${node(to)}`,
      ),
    ].join('\n');
  } else {
    const groups = citations
      .slice(0, 4)
      .map((chunk) => ({
        heading: clean(chunk.heading),
        lines: sentences(chunk.text).slice(0, 2).map(clean).filter(Boolean),
      }));
    if (kind === 'mindmap')
      spec = [
        'mindmap',
        '  root((Source concepts))',
        ...groups.flatMap((group, index) => [
          `    T${index}["${group.heading}"]`,
          ...group.lines.map((line, n) => `      T${index}L${n}["${line}"]`),
        ]),
      ].join('\n');
    else
      spec = [
        'flowchart TB',
        '  Root["Source concepts"]',
        ...groups.flatMap((group, index) => [
          `  Root --- T${index}["${group.heading}"]`,
          ...group.lines.map(
            (line, n) => `  T${index} --- T${index}L${n}["${line}"]`,
          ),
        ]),
      ].join('\n');
  }
  if (spec.length > 8000)
    throw new Error('The resulting diagram is too large.');
  return { kind: 'mermaid', spec, citations };
}
