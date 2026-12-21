import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AIProvider } from './providers/ai.provider';
import { RetrievalService } from './retrieval.service';
import { ChatDto } from './dto';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly retrieval: RetrievalService,
    private readonly ai: AIProvider,
  ) {}

  async chat(dto: ChatDto, staffUser?: { id: string; role: string }) {
    const language = dto.language ?? this.detectLanguage(dto.message);
    const isStaffChannel = dto.channel === 'STAFF' || !!staffUser;

    const conversation = await this.prisma.conversation.upsert({
      where: { sessionKey: dto.sessionKey },
      create: {
        sessionKey: dto.sessionKey,
        language,
        channel: (dto.channel ?? 'WEB') as any,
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

    // Customer questions are analytics/gap signals, not training truth.
    const evidence = await this.retrieval.search(dto.message, language, {
      visibility: isStaffChannel ? 'STAFF_RESTRICTED' : 'PUBLIC',
      staff: isStaffChannel,
    });

    const generated = await this.ai.answer(dto.message, language, evidence);
    const assistantMessage = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: generated.answer,
        language,
        intent: this.classifyIntent(dto.message),
        status: generated.grounded ? 'GROUNDED' : 'ABSTAINED',
      },
    });

    if (!generated.grounded) {
      const existing = await this.prisma.knowledgeGap.findFirst({
        where: {
          question: dto.message,
          language,
          status: 'OPEN',
        },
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
            language,
            intent: this.classifyIntent(dto.message),
            privacyReviewed: false,
          },
        });
      }
    }

    if (generated.grounded) {
      await this.prisma.messageCitation.createMany({
        data: evidence.map((e) => ({
          messageId: assistantMessage.id,
          chunkId: e.chunkId,
          score: e.score,
        })),
      });
    }

    return {
      conversationId: conversation.id,
      messageId: assistantMessage.id,
      answer: generated.answer,
      language,
      status: generated.grounded ? 'GROUNDED' : 'ABSTAINED',
      citations: evidence.map((e) => ({
        document: e.title,
        page: e.pageNumber ?? null,
        excerpt: e.text.slice(0, 220),
      })),
      nextStep: generated.grounded ? null : 'QUESTION_CAPTURED_FOR_REVIEW',
    };
  }

  private detectLanguage(text: string): string {
    return /[\u1200-\u137F]/.test(text) ? 'am' : 'en';
  }

  private classifyIntent(text: string): string {
    const t = text.toLowerCase();
    if (/lease|machinery|equipment|ኪራይ/.test(t)) return 'LEASE_FINANCING';
    if (/repay|installment|restructur|ክፍያ/.test(t)) return 'REPAYMENT';
    if (/document|requirement|apply|application|ሰነድ/.test(t)) return 'APPLICATION_PROCESS';
    if (/interest|rate|loan|finance|credit|ብድር/.test(t)) return 'FINANCING_INFORMATION';
    return 'GENERAL_OR_UNKNOWN';
  }
}
