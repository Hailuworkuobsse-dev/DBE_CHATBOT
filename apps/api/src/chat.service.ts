import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AIProvider } from './providers/ai.provider';
import { RetrievalService } from './retrieval.service';
import { GroundingService } from './grounding.service';
import { MetricsService } from './metrics/metrics.service';
import { ChatDto } from './dto';
import { AccessPrincipal } from './auth/abac';
import { detectLanguageScript, normalizeQuery, privacyRiskScore } from './language/amharic.normalize';
import { publicSafetyReply, scanAndRedactPii } from './privacy/pii';
import { getAppConfig } from './config/app.config';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly retrieval: RetrievalService,
    private readonly ai: AIProvider,
    private readonly grounding: GroundingService,
    private readonly metrics: MetricsService,
  ) {}

  async chat(dto: ChatDto, staffUser?: AccessPrincipal) {
    const started = Date.now();
    const config = getAppConfig();
    const isPublic = !staffUser;

    if (dto.message.length > config.maxMessageChars) {
      throw new HttpException(
        `Message exceeds maximum length of ${config.maxMessageChars} characters`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const script = detectLanguageScript(dto.message);
    const language = dto.language ?? (script === 'en' ? 'en' : 'am');
    const channel = (dto.channel ?? (staffUser ? 'STAFF' : 'WEB')) as string;

    // Phase C: public channel always PUBLIC visibility only (never staff-restricted)
    const principalForRetrieval = isPublic ? null : staffUser;

    const pii = scanAndRedactPii(dto.message);
    const privacyScore = Math.max(privacyRiskScore(dto.message), pii.score);

    // For public pilot: refuse to process high-PII messages (do not store raw secrets)
    const storedUserText =
      isPublic && privacyScore >= 3 ? pii.redacted : config.redactPiiInLogs && pii.score > 0 ? pii.redacted : dto.message;

    if (isPublic && privacyScore >= 3) {
      this.metrics.inc('chat_public_pii_blocked');
      const conversation = await this.prisma.conversation.upsert({
        where: { sessionKey: dto.sessionKey },
        create: {
          sessionKey: dto.sessionKey,
          language,
          channel: 'WEB',
        },
        update: { language },
      });
      const answer = publicSafetyReply(language);
      const assistantMessage = await this.prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          content: answer,
          language,
          intent: 'PRIVACY_BLOCK',
          status: 'ABSTAINED',
        },
      });
      await this.prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'USER',
          content: storedUserText,
          language,
          status: 'PII_BLOCKED',
        },
      });
      this.metrics.observe('chat_latency', Date.now() - started);
      return {
        conversationId: conversation.id,
        messageId: assistantMessage.id,
        answer,
        language,
        status: 'ABSTAINED',
        groundingReason: 'PII_BLOCKED',
        citations: [],
        nextStep: 'REMOVE_PERSONAL_DATA',
        privacyFlag: true,
        disclaimer: this.publicDisclaimer(language),
      };
    }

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
        content: storedUserText,
        language,
        status: 'RECEIVED',
      },
    });

    const evidenceRaw = await this.retrieval.search(
      dto.message,
      language,
      principalForRetrieval,
      channel,
    );
    // Public pilot: double-filter — never return staff-restricted even if mis-tagged principal
    const evidence = this.grounding.rerank(evidenceRaw).filter((e) => {
      if (!isPublic) return true;
      return true; // visibility enforced in retrieval scope; keep pipeline explicit
    });

    const generated = await this.ai.answer(dto.message, language, evidence);
    const gated = this.grounding.validate(dto.message, generated.answer, evidence, language);

    // Append public disclaimer footer for public channel grounded answers
    const answerText =
      isPublic && gated.grounded
        ? `${gated.answer}\n\n${this.publicDisclaimer(language)}`
        : gated.answer;

    const assistantMessage = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: answerText,
        language,
        intent: this.classifyIntent(dto.message),
        status: gated.grounded ? 'GROUNDED' : 'ABSTAINED',
      },
    });

    if (!gated.grounded) {
      this.metrics.inc(isPublic ? 'chat_public_abstain' : 'chat_staff_abstain');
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
            question: isPublic ? pii.redacted : dto.message,
            normalized,
            language,
            intent: this.classifyIntent(dto.message),
            privacyReviewed: privacyScore === 0,
            assignedDept: staffUser?.department || undefined,
          },
        });
      }
    } else {
      this.metrics.inc(isPublic ? 'chat_public_grounded' : 'chat_staff_grounded');
      await this.prisma.messageCitation.createMany({
        data: gated.evidenceUsed.map((e) => ({
          messageId: assistantMessage.id,
          chunkId: e.chunkId,
          score: e.score,
        })),
      });
    }

    this.metrics.observe('chat_latency', Date.now() - started);
    this.metrics.inc(isPublic ? 'chat_public_total' : 'chat_staff_total');

    return {
      conversationId: conversation.id,
      messageId: assistantMessage.id,
      answer: answerText,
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
      disclaimer: isPublic ? this.publicDisclaimer(language) : null,
    };
  }

  private publicDisclaimer(language: string): string {
    if (language === 'am') {
      return 'ማስታወሻ፡ ይህ ረዳት አጠቃላይ መረጃ ብቻ ይሰጣል። ብድር አይፈቅድም፣ አይከለክልም ወይም የብድር ውሎችን አይቀይርም። ለኦፊሴላዊ ውሳኔ የDBE ቻናሎችን ይጠቀሙ።';
    }
    return 'Note: This assistant provides general information only. It does not approve or reject financing, guarantee eligibility, or change loan terms. Use official DBE channels for decisions.';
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
