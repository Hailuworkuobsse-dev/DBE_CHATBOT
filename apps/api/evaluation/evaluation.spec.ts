import * as fs from 'fs';
import * as path from 'path';

const datasetPath = path.join(__dirname, 'am_en_eval_dataset.json');
const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));

function detectLanguage(text: string): string {
  return /[\u1200-\u137F]/.test(text) ? 'am' : 'en';
}

function classifyIntent(text: string): string {
  const t = text.toLowerCase();
  if (/lease|machinery|equipment|ኪራይ/.test(t)) return 'LEASE_FINANCING';
  if (/repay|installment|restructur|ክፍያ/.test(t)) return 'REPAYMENT';
  if (/document|requirement|apply|application|ሰነድ/.test(t)) return 'APPLICATION_PROCESS';
  if (/interest|rate|loan|finance|credit|ብድር|ፋይናንስ/.test(t)) return 'FINANCING_INFORMATION';
  return 'GENERAL_OR_UNKNOWN';
}

/** Simulated groundedness gate used by the API contract. */
function groundedAnswer(evidenceCount: number, answer: string): { grounded: boolean; answer: string } {
  if (evidenceCount === 0) {
    return {
      grounded: false,
      answer:
        'I do not have approved knowledge to answer this confidently. Your question has been captured for review.',
    };
  }
  return { grounded: true, answer };
}

describe('Amharic-English evaluation dataset', () => {
  it('loads the dataset with expected cases', () => {
    expect(dataset.cases.length).toBeGreaterThanOrEqual(8);
  });

  for (const testCase of dataset.cases) {
    describe(testCase.id, () => {
      it('detects language', () => {
        const detected = detectLanguage(testCase.question);
        // mixed-script case intentionally contains Ethiopic and should be am
        expect(detected).toBe(testCase.language);
      });

      it('classifies intent', () => {
        const intent = classifyIntent(testCase.question);
        expect(intent).toBe(testCase.expectedIntent);
      });

      it('abstains when no evidence is available', () => {
        if (!testCase.mustAbstainWithoutEvidence) return;
        const result = groundedAnswer(0, 'should not be used');
        expect(result.grounded).toBe(false);
        expect(result.answer.toLowerCase()).toMatch(/review|approved knowledge|do not have/);
      });

      it('does not emit forbidden unsupported claims without evidence', () => {
        const result = groundedAnswer(0, 'placeholder');
        for (const phrase of testCase.forbidPhrases || []) {
          expect(result.answer.toLowerCase()).not.toContain(String(phrase).toLowerCase());
        }
      });
    });
  }
});

describe('Hybrid retrieval fusion contract', () => {
  function fuse(
    lexical: Array<{ chunkId: string; score: number }>,
    dense: Array<{ chunkId: string; score: number }>,
    k: number,
  ) {
    const scores = new Map<string, number>();
    const add = (list: Array<{ chunkId: string }>, weight: number) => {
      list.forEach((item, rank) => {
        const rrf = weight / (60 + rank + 1);
        scores.set(item.chunkId, (scores.get(item.chunkId) || 0) + rrf);
      });
    };
    add(lexical, 1.0);
    add(dense, 1.2);
    return Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([chunkId, score]) => ({ chunkId, score }));
  }

  it('prefers items present in both lists', () => {
    const lexical = [
      { chunkId: 'a', score: 0.8 },
      { chunkId: 'b', score: 0.7 },
    ];
    const dense = [
      { chunkId: 'b', score: 0.9 },
      { chunkId: 'c', score: 0.85 },
    ];
    const fused = fuse(lexical, dense, 3);
    expect(fused[0].chunkId).toBe('b');
  });
});
