import { randomUUID } from 'node:crypto';
import { sentences, terms } from '../retrieval';
import type { Chunk, Difficulty, Format, Question, Subject } from '../types';

export const formats: Format[] = [
  'Multiple Choice',
  'Short Answer',
  'Concept/Error Check',
];
export const difficulties: Difficulty[] = [
  'Foundational',
  'Intermediate',
  'Advanced',
];
export function score(entry?: { correct: number; total: number }) {
  return entry?.total ? Math.round((100 * entry.correct) / entry.total) : 0;
}
export function updateMastery(
  subject: Subject,
  heading: string,
  correct: boolean,
) {
  const entry = Object.hasOwn(subject.mastery, heading)
    ? subject.mastery[heading]
    : { correct: 0, total: 0 };
  const next = {
    correct: entry.correct + Number(correct),
    total: entry.total + 1,
  };
  Object.defineProperty(subject.mastery, heading, {
    value: next,
    writable: true,
    enumerable: true,
    configurable: true,
  });
  return { score: score(next), delta: score(next) - score(entry) };
}
export function weakChunks(subject: Subject, chunks: Chunk[]) {
  return [...chunks].sort(
    (a, b) =>
      score(subject.mastery[a.heading]) - score(subject.mastery[b.heading]),
  );
}
export function createQuestions(
  chunks: Chunk[],
  format: Format,
  difficulty: Difficulty,
): Question[] {
  return [...new Map(chunks.map((chunk) => [chunk.heading, chunk])).values()]
    .slice(0, 5)
    .flatMap((citation, index) => {
      const lines = sentences(citation.text).filter(
        (line) => terms(line).length >= 2,
      );
      const line =
        lines[Math.min(difficulties.indexOf(difficulty), lines.length - 1)];
      if (!line) return [];
      const words = line.match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) || [];
      const meaningful = words.filter((word) => terms(word).length > 0);
      const answerWord =
        meaningful.length > 1
          ? meaningful[Math.max(1, Math.floor(meaningful.length / 2))]
          : words.at(-1);
      if (!answerWord) return [];
      const mask = line.replace(
        new RegExp(`\\b${answerWord}\\b`, 'iu'),
        '____',
      );
      if (mask === line) return [];
      const concepts = [
        ...new Set(chunks.flatMap((chunk) => terms(chunk.heading))),
      ].filter(
        (word) =>
          word !== answerWord.toLowerCase() && !terms(line).includes(word),
      );
      const alternatives = [
        ...new Set(
          [
            ...concepts,
            'unrelated',
            'unspecified',
            'identical',
            'absent',
            'constant',
          ].filter((word) => word !== answerWord.toLowerCase()),
        ),
      ].slice(0, 3);
      const base = {
        id: randomUUID(),
        format,
        difficulty,
        citation,
        rubric: line,
      };
      if (format === 'Multiple Choice') {
        alternatives.splice(
          (index + difficulties.indexOf(difficulty) + 1) % 4,
          0,
          answerWord,
        );
        return [
          {
            ...base,
            prompt: `Which term completes this statement from ${citation.heading}? “${mask}”`,
            options: alternatives,
            answer: answerWord,
          },
        ];
      }
      if (format === 'Concept/Error Check') {
        const altered = index % 2 === 0;
        return [
          {
            ...base,
            prompt: `Does this statement match the source? “${altered ? mask.replace('____', alternatives[0]) : line}”`,
            options: ['Matches the source', 'Contains an error'],
            answer: altered ? 'Contains an error' : 'Matches the source',
          },
        ];
      }
      return [
        {
          ...base,
          prompt:
            difficulty === 'Advanced'
              ? `Restate this idea from ${citation.heading} in a complete sentence, including the missing term. “${mask}”`
              : `Supply the missing term. “${mask}”`,
          options: [],
          answer: answerWord,
        },
      ];
    });
}
export function grade(question: Question, response: string) {
  const normalize = (value: string) =>
    value
      .toLowerCase()
      .trim()
      .replace(/[.!?]$/, '');
  if (
    question.format === 'Short Answer' &&
    question.difficulty === 'Advanced'
  ) {
    const words = terms(response),
      expected = terms(question.rubric);
    return (
      words.includes(question.answer.toLowerCase()) &&
      expected.filter((word) => words.includes(word)).length >=
        Math.ceil(expected.length * 0.7)
    );
  }
  return normalize(response) === normalize(question.answer);
}
