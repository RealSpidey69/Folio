export type SourceType = 'pdf' | 'ppt' | 'pptx' | 'md' | 'txt';
export interface Chunk {
  id: string;
  fileName: string;
  sourceType: SourceType;
  pageOrSlideNumber: number;
  heading: string;
  text: string;
}
export interface Source {
  id: string;
  name: string;
  type: SourceType;
  units: number;
  chunks: Chunk[];
}
export interface Subject {
  id: string;
  name: string;
  sources: Source[];
  mastery: Record<string, { correct: number; total: number }>;
}
export type Format = 'Multiple Choice' | 'Short Answer' | 'Concept/Error Check';
export type Difficulty = 'Foundational' | 'Intermediate' | 'Advanced';
export interface Question {
  id: string;
  format: Format;
  difficulty: Difficulty;
  prompt: string;
  options: string[];
  answer: string;
  rubric: string;
  citation: Chunk;
}
export type PublicQuestion = Omit<Question, 'answer' | 'rubric'>;
export type DiagramKind =
  | 'flowchart'
  | 'sequenceDiagram'
  | 'stateDiagram-v2'
  | 'mindmap'
  | 'bar'
  | 'pie'
  | 'comparison';
export type Visual =
  | { kind: 'mermaid'; spec: string; citations: Chunk[] }
  | {
      kind: 'chart';
      chart: 'bar' | 'pie' | 'comparison';
      spec: { label: string; value: number }[];
      citations: Chunk[];
    };
