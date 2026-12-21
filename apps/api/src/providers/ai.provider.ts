export type Evidence = {
  chunkId: string;
  text: string;
  title: string;
  pageNumber?: number | null;
  sourceId: string;
  score?: number;
};

export type GeneratedAnswer = {
  answer: string;
  language: string;
  grounded: boolean;
};

export abstract class AIProvider {
  abstract answer(question: string, language: string, evidence: Evidence[]): Promise<GeneratedAnswer>;
}
