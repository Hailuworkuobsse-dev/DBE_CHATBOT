import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class KnowledgeService {
  constructor(private readonly prisma: PrismaService) {}
  async listGaps() {
    return this.prisma.knowledgeGap.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take: 100 });
  }
  async submitCandidate(input: { question: string; answer: string; category: string; language: string; contributorRef: string }) {
    return this.prisma.knowledgeEntry.create({
      data: { question: input.question, answer: input.answer, category: input.category,
        language: input.language, createdBy: input.contributorRef, status: 'DRAFT' },
    });
  }
  async review(entryId: string, reviewerRef: string, decision: 'APPROVE'|'REJECT'|'REQUEST_CHANGES', comments?: string) {
    const entry = await this.prisma.knowledgeEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new NotFoundException('Knowledge entry not found');
    if (decision === 'APPROVE') {
      throw new ForbiddenException('Publishing requires the production reviewer authorization module.');
    }
    return this.prisma.review.create({ data: { knowledgeEntryId: entryId, reviewerRef, decision, comments } });
  }
}
