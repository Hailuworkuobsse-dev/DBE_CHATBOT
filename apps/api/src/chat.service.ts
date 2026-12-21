import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AIProvider } from './providers/ai.provider';
import { RetrievalService } from './retrieval.service';
import { GroundingService } from './grounding.service';
import { ChatDto } from './dto';
import { AccessPrincipal } from './auth/abac';
import { detectLanguageScript, normalizeQuery, privacyRiskScore } from './language/amharic.normalize';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly retrieval: RetrievalService,
    private readonly ai: AIProvider,
    private readonly grounding: GroundingService,
  ) {}

  async chat(dto: ChatDto, staffUser?: AccessPrincipal) {
    const script = detectLanguageScript(dto.message);
    const language = dto.language ?? (script === 'en' ? 'en' : 'am');
    const channel = (dto.channel ?? (staffUser ? 'STAFF' : 'WEB')) as string;

    const conversation = await this.prisma.conversation.upsert({
      where: { sessionKey: dto.sessionKey },
      create: {
        sessionKey: dto.sessionKey,
        language,
        channel: channel as any,
        userRef: staffUser?.id,
      },
      update: { language },
    });

    await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: dto.message,
        language,
        status: 'RECEIVED',
      },
    });

    const privacyScore = privacyRiskScore(dto.message);
    const evidenceRaw = await this.retrieval.search(
      dto.message,
      language,
      staffUser,
      channel,
    );
    const evidence = this.grounding.rerank(evidenceRaw);

    const generated = await this.ai.answer(dto.message, language, evidence);
    const gated = this.grounding.validate(
      dto.message,
      generated.answer,
      evidence,
      language,
    );

    const assistantMessage = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: gated.answer,
        language,
        intent: this.classifyIntent(dto.message),
        status: gated.grounded ? 'GROUNDED' : 'ABSTAINED',
      },
    });

    if (!gated.grounded) {
      const normalized = normalizeQuery(dto.message);
      const existing = await this.prisma.knowledgeGap.findFirst({
        where: { normalized, language, status: 'OPEN' },
      });
      if (existing) {
        await this.prisma.knowledgeGap.update({
          where: { id: existing.id },
          data: { occurrenceCount: { increment: 1 } },
        });
      } else {
        await this.prisma.knowledgeGap.create({
          data: {
            question: dto.message,
            normalized,
            language,
            intent: this.classifyIntent(dto.message),
            privacyReviewed: privacyScore === 0,
            assignedDept: staffUser?.department || undefined,
          },
        });
      }
    }

    if (gated.grounded) {
      await this.prisma.messageCitation.createMany({
        data: gated.evidenceUsed.map((e) => ({
          messageId: assistantMessage.id,
          chunkId: e.chunkId,
          score: e.score,
        })),
      });
    }

    return {
      conversationId: conversation.id,
      messageId: assistantMessage.id,
      answer: gated.answer,
      language,
      status: gated.grounded ? 'GROUNDED' : 'ABSTAINED',
      groundingReason: gated.reason || null,
      citations: gated.evidenceUsed.map((e) => ({
        document: e.title,
        page: e.pageNumber ?? null,
        excerpt: e.text.slice(0, 220),
      })),
      nextStep: gated.grounded ? null : 'QUESTION_CAPTURED_FOR_REVIEW',
      privacyFlag: privacyScore > 0,
    };
  }

  private classifyIntent(text: string): string {
    const t = text.toLowerCase();
    if (/lease|machinery|equipment|ኪራይ/.test(t)) return 'LEASE_FINANCING';
    if (/repay|installment|restructur|ክፍያ/.test(t)) return 'REPAYMENT';
    if (/document|requirement|apply|application|ሰነድ|ማመልከቻ/.test(t)) return 'APPLICATION_PROCESS';
    if (/interest|rate|loan|finance|credit|ብድር|ፋይናንስ|ወለድ/.test(t)) return 'FINANCING_INFORMATION';
    return 'GENERAL_OR_UNKNOWN';
  }
}
