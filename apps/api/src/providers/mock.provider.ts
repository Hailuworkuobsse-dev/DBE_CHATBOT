import { Injectable } from '@nestjs/common';
import { AIProvider, Evidence, GeneratedAnswer } from './ai.provider';

@Injectable()
export class MockAIProvider extends AIProvider {
  async answer(question: string, language: string, evidence: Evidence[]): Promise<GeneratedAnswer> {
    if (!evidence.length) {
      const amharic = language.toLowerCase().startsWith('am');
      return {
        language,
        grounded: false,
        answer: amharic
          ? 'ამ კითხვაზე დასადასტურებელი, დამტკიცებული ინფორმაცია ვერ მოიძებნა. გთხოვთ, დაუკავშირდეთ DBE-ის შესაბამის ოფისს ან დატოვოთ საკონტაქტო მოთხოვნა.'
          : 'I could not find approved evidence to answer this reliably. Please contact the appropriate DBE office or submit this question for staff review.',
      };
    }
    const excerpts = evidence.slice(0, 3).map((e, i) => `${i + 1}. ${e.text.slice(0, 420)}`).join('\n\n');
    return {
      language,
      grounded: true,
      answer: `I found approved knowledge that may address your question. Please review the cited source excerpts below and confirm any case-specific details with DBE.\n\n${excerpts}`,
    };
  }
}
