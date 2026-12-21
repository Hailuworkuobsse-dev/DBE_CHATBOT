import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { IngestionService } from './ingestion.service';

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ingestion: IngestionService,
  ) {}

  async listGaps(status = 'OPEN') {
    return this.prisma.knowledgeGap.findMany({
      where: { status },
      orderBy: [{ occurrenceCount: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
  }

  async listEntries(filters?: { status?: string; language?: string }) {
    return this.prisma.knowledgeEntry.findMany({
      where: {
        status: filters?.status as any,
        language: filters?.language,
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: { reviews: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
  }

  async getEntry(id: string) {
    const entry = await this.prisma.knowledgeEntry.findUnique({
      where: { id },
      include: { reviews: { orderBy: { createdAt: 'desc' } } },
    });
    if (!entry) throw new NotFoundException('Knowledge entry not found');
    return entry;
  }

  async submitCandidate(input: {
    question: string;
    answer: string;
    category: string;
    language: string;
    contributorRef: string;
    intent?: string;
  }) {
    const entry = await this.prisma.knowledgeEntry.create({
      data: {
        question: input.question,
        answer: input.answer,
        category: input.category,
        language: input.language,
        intent: input.intent,
        createdBy: input.contributorRef,
        status: 'DRAFT',
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        actorRef: input.contributorRef,
        action: 'KNOWLEDGE_SUBMIT',
        resource: 'KnowledgeEntry',
        resourceId: entry.id,
      },
    });

    return entry;
  }

  async submitForReview(entryId: string, actorRef: string) {
    const entry = await this.prisma.knowledgeEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException('Knowledge entry not found');
    if (!['DRAFT', 'REJECTED'].includes(entry.status)) {
      throw new BadRequestException('Only draft or rejected entries can be submitted for review');
    }
    return this.prisma.knowledgeEntry.update({
      where: { id: entryId },
      data: { status: 'IN_REVIEW' },
    });
  }

  async review(
    entryId: string,
    reviewerRef: string,
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES',
    comments?: string,
  ) {
    const entry = await this.prisma.knowledgeEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException('Knowledge entry not found');
    if (entry.status !== 'IN_REVIEW') {
      throw new BadRequestException('Only entries submitted for review can be reviewed');
    }
    if (entry.createdBy && entry.createdBy === reviewerRef) {
      throw new ForbiddenException('A contributor cannot review their own knowledge submission');
    }

    const nextStatus =
      decision === 'APPROVE' ? 'APPROVED' :
      decision === 'REJECT' ? 'REJECTED' : 'DRAFT';

    return this.prisma.$transaction(async (tx) => {
      // Conditional update prevents two reviewers from deciding the same pending version.
      const changed = await tx.knowledgeEntry.updateMany({
        where: { id: entryId, status: 'IN_REVIEW', NOT: { createdBy: reviewerRef } },
        data: {
          status: nextStatus,
          reviewedBy: reviewerRef,
          approvedAt: decision === 'APPROVE' ? new Date() : null,
        },
      });
      if (changed.count !== 1) {
        throw new BadRequestException('Entry is no longer available for review');
      }

      await tx.review.create({
        data: {
          knowledgeEntryId: entryId,
          reviewerRef,
          decision,
          comments,
        },
      });

      await tx.auditEvent.create({
        data: {
          actorRef: reviewerRef,
          action: `KNOWLEDGE_${decision}`,
          resource: 'KnowledgeEntry',
          resourceId: entryId,
          metadata: { comments },
        },
      });

      return tx.knowledgeEntry.findUniqueOrThrow({ where: { id: entryId } });
    });
  }

  async publish(entryId: string, publisherRef: string) {
    const entry = await this.prisma.knowledgeEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException('Knowledge entry not found');
    if (entry.status !== 'APPROVED') {
      throw new ForbiddenException('Only approved knowledge can be published');
    }

    const updated = await this.prisma.knowledgeEntry.update({
      where: { id: entryId },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
        effectiveFrom: entry.effectiveFrom || new Date(),
      },
    });

    // Materialize published Q&A into a verified document chunk for retrieval.
    const source = await this.prisma.knowledgeSource.create({
      data: {
        title: `Published Q&A: ${entry.question.slice(0, 120)}`,
        sourceType: 'KNOWLEDGE_ENTRY',
        authority: 'REVIEWED',
        status: 'VERIFIED',
        effectiveFrom: updated.effectiveFrom,
        effectiveTo: updated.effectiveTo,
      },
    });

    const document = await this.prisma.document.create({
      data: {
        sourceId: source.id,
        title: entry.question.slice(0, 200),
        mimeType: 'text/plain',
        visibility: entry.visibility,
      },
    });

    const chunk = await this.prisma.knowledgeChunk.create({
      data: {
        documentId: document.id,
        chunkIndex: 0,
        text: `Q: ${entry.question}\n\nA: ${entry.answer}`,
        language: entry.language,
        sectionTitle: entry.category,
        approved: true,
      },
    });

    // Best-effort vector index
    try {
      await this.ingestion.reindexApprovedChunks(50);
    } catch {
      // non-fatal for publish
    }

    await this.prisma.auditEvent.create({
      data: {
        actorRef: publisherRef,
        action: 'KNOWLEDGE_PUBLISH',
        resource: 'KnowledgeEntry',
        resourceId: entryId,
        metadata: { chunkId: chunk.id, documentId: document.id },
      },
    });

    return updated;
  }

  async listDocuments() {
    return this.prisma.document.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' },
      include: {
        source: true,
        _count: { select: { chunks: true } },
      },
    });
  }

  async approveDocumentChunks(documentId: string, actorRef: string) {
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { source: true, chunks: true },
    });
    if (!document) throw new NotFoundException('Document not found');

    await this.prisma.knowledgeSource.update({
      where: { id: document.sourceId },
      data: { status: 'VERIFIED' },
    });

    await this.prisma.knowledgeChunk.updateMany({
      where: { documentId },
      data: { approved: true },
    });

    await this.ingestion.reindexApprovedChunks(200);

    await this.prisma.auditEvent.create({
      data: {
        actorRef,
        action: 'DOCUMENT_APPROVE',
        resource: 'Document',
        resourceId: documentId,
      },
    });

    return { documentId, approvedChunks: document.chunks.length };
  }
}
