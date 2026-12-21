import { Injectable } from '@nestjs/common';
import { Evidence } from './providers/ai.provider';

export type GroundingResult = {
  grounded: boolean;
  answer: string;
  reason?: string;
  evidenceUsed: Evidence[];
};

/**
 * Phase B grounding gate: drop low-score evidence, require overlap between
 * answer content and evidence, force abstention on high-risk unsupported claims.
 */
@Injectable()
export class GroundingService {
  private readonly minScore = Number(process.env.GROUNDING_MIN_SCORE || 0.12);
  private readonly minOverlapTokens = Number(process.env.GROUNDING_MIN_OVERLAP || 2);

  rerank(evidence: Evidence[], limit = 6): Evidence[] {
    return [...evidence]
      .filter((e) => (e.score ?? 0) >= this.minScore || evidence.length <= 3)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, limit);
  }

  validate(question: string, answer: string, evidence: Evidence[], language: string): GroundingResult {
    const ranked = this.rerank(evidence);

    if (!ranked.length) {
      return {
        grounded: false,
        answer: this.abstainMessage(language),
        reason: 'NO_EVIDENCE',
        evidenceUsed: [],
      };
    }

    if (this.looksLikeUnsupportedCommitment(answer)) {
      return {
        grounded: false,
        answer: this.abstainMessage(language),
        reason: 'UNSUPPORTED_COMMITMENT',
        evidenceUsed: [],
      };
    }

    const overlap = this.tokenOverlap(answer, ranked.map((e) => e.text).join(' '));
    if (overlap < this.minOverlapTokens && answer.length > 80) {
      // Likely hallucinated relative to evidence
      return {
        grounded: false,
        answer: this.abstainMessage(language),
        reason: 'LOW_EVIDENCE_OVERLAP',
        evidenceUsed: [],
      };
    }

    return {
      grounded: true,
      answer,
      evidenceUsed: ranked,
    };
  }

  private looksLikeUnsupportedCommitment(answer: string): boolean {
    const a = answer.toLowerCase();
    const patterns = [
      /you are approved/,
      /your loan is approved/,
      /guaranteed approval/,
      /will be approved/,
      /interest rate is exactly/,
      /\d+(\.\d+)?\s*%\s*interest/,
      /send (your )?national id/,
      /provide your account number/,
    ];
    return patterns.some((p) => p.test(a));
  }

  private tokenOverlap(answer: string, evidenceText: string): number {
    const stop = new Set([
      'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'is', 'are', 'on', 'at', 'by',
      'with', 'this', 'that', 'it', 'as', 'be', 'from', 'your', 'you', 'we', 'can', 'will',
    ]);
    const tokenize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 2 && !stop.has(t));

    const aTokens = new Set(tokenize(answer));
    const eTokens = new Set(tokenize(evidenceText));
    let overlap = 0;
    for (const t of aTokens) {
      if (eTokens.has(t)) overlap += 1;
    }
    return overlap;
  }

  private abstainMessage(language: string): string {
    if (language === 'am') {
      return 'ከተፈቀደ እውቀት በቂ ማረጋገጫ ስለሌለ በእርግጠኝነት መመለስ አልችልም። ጥያቄዎ ለግምገማ ተይዟል።';
    }
    return 'I do not have approved knowledge to answer this confidently. Your question has been captured for review.';
  }
}
