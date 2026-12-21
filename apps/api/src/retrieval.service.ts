import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { Evidence } from './providers/ai.provider';

/** Approved/public/verified MySQL lexical baseline. Add Qdrant dense retrieval and reranking before pilot. */
@Injectable()
export class RetrievalService {
  constructor(private readonly prisma: PrismaService) {}
  async search(query: string, language: string): Promise<Evidence[]> {
    const terms = query.trim().split(/\s+/).filter(t => t.length > 2).slice(0, 8);
    if (!terms.length) return [];
    const where = {
      approved: true, language,
      document: { visibility: 'PUBLIC' as const, source: { status: 'VERIFIED' as const } },
      OR: terms.map(term => ({ text: { contains: term } })),
    };
    const rows = await this.prisma.knowledgeChunk.findMany({
      where, take: 8, include: { document: { include: { source: true } } },
      orderBy: { chunkIndex: 'asc' },
    });
    return rows.map(row => ({
      chunkId: row.id, text: row.text, title: row.document.title,
      pageNumber: row.pageNumber, sourceId: row.document.sourceId, score: 0.5,
    }));
  }
}
