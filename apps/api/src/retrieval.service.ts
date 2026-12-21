import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { Evidence } from './providers/ai.provider';
import { EmbeddingProvider } from './providers/embedding.provider';
import { QdrantService } from './qdrant.service';

/** Hybrid retrieval: MySQL lexical + Qdrant dense vectors with score fusion and effective-date filters. */
@Injectable()
export class RetrievalService {
  private readonly logger = new Logger(RetrievalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingProvider,
    private readonly qdrant: QdrantService,
  ) {}

  async search(
    query: string,
    language: string,
    options?: { visibility?: 'PUBLIC' | 'STAFF_RESTRICTED'; staff?: boolean },
  ): Promise<Evidence[]> {
    const visibility = options?.visibility ?? 'PUBLIC';
    const [lexical, dense] = await Promise.all([
      this.lexicalSearch(query, language, visibility),
      this.denseSearch(query, language, visibility),
    ]);

    const fused = this.fuseResults(lexical, dense, 8);
    this.logger.debug(
      `Hybrid retrieval: lexical=${lexical.length} dense=${dense.length} fused=${fused.length}`,
    );
    return fused;
  }

  private effectiveDateFilter(now: Date) {
    return {
      AND: [
        {
          OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }],
        },
        {
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
      ],
    };
  }

  private async lexicalSearch(
    query: string,
    language: string,
    visibility: 'PUBLIC' | 'STAFF_RESTRICTED',
  ): Promise<Evidence[]> {
    const terms = query
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 2)
      .slice(0, 8);
    if (!terms.length) return [];

    const now = new Date();
    const visibilityFilter =
      visibility === 'PUBLIC'
        ? { visibility: 'PUBLIC' as const }
        : { visibility: { in: ['PUBLIC', 'STAFF_RESTRICTED'] as const } };

    const where = {
      approved: true,
      language,
      document: {
        ...visibilityFilter,
        source: {
          status: 'VERIFIED' as const,
          ...this.effectiveDateFilter(now),
        },
      },
      OR: terms.map((term) => ({ text: { contains: term } })),
    };

    const rows = await this.prisma.knowledgeChunk.findMany({
      where,
      take: 12,
      include: { document: { include: { source: true } } },
      orderBy: { chunkIndex: 'asc' },
    });

    return rows.map((row, idx) => ({
      chunkId: row.id,
      text: row.text,
      title: row.document.title,
      pageNumber: row.pageNumber,
      sourceId: row.document.sourceId,
      score: Math.max(0.15, 0.85 - idx * 0.05),
    }));
  }

  private async denseSearch(
    query: string,
    language: string,
    visibility: 'PUBLIC' | 'STAFF_RESTRICTED',
  ): Promise<Evidence[]> {
    if (!this.qdrant.isEnabled()) return [];

    try {
      const [queryVec] = await this.embeddings.embed([query]);
      const must: any[] = [
        { key: 'approved', match: { value: true } },
        { key: 'language', match: { value: language } },
        { key: 'sourceStatus', match: { value: 'VERIFIED' } },
      ];
      if (visibility === 'PUBLIC') {
        must.push({ key: 'visibility', match: { value: 'PUBLIC' } });
      }

      const hits = await this.qdrant.search(queryVec, 12, { must });
      if (!hits.length) return [];

      const chunkIds = hits.map((h) => String(h.payload.chunkId || h.id));
      const now = new Date();
      const rows = await this.prisma.knowledgeChunk.findMany({
        where: {
          id: { in: chunkIds },
          approved: true,
          document: {
            source: {
              status: 'VERIFIED',
              ...this.effectiveDateFilter(now),
            },
          },
        },
        include: { document: { include: { source: true } } },
      });
      const byId = new Map(rows.map((r) => [r.id, r]));

      return hits
        .map((hit) => {
          const chunkId = String(hit.payload.chunkId || hit.id);
          const row = byId.get(chunkId);
          if (!row) return null;
          return {
            chunkId: row.id,
            text: row.text,
            title: row.document.title,
            pageNumber: row.pageNumber,
            sourceId: row.document.sourceId,
            score: hit.score,
          } as Evidence;
        })
        .filter((x): x is Evidence => x !== null);
    } catch (err) {
      this.logger.warn(`Dense search failed, falling back to lexical: ${err}`);
      return [];
    }
  }

  /** Reciprocal rank fusion of lexical and dense result lists. */
  private fuseResults(lexical: Evidence[], dense: Evidence[], k: number): Evidence[] {
    const scores = new Map<string, { evidence: Evidence; score: number }>();
    const add = (list: Evidence[], weight: number) => {
      list.forEach((item, rank) => {
        const rrf = weight / (60 + rank + 1);
        const existing = scores.get(item.chunkId);
        if (existing) {
          existing.score += rrf;
          if ((item.score ?? 0) > (existing.evidence.score ?? 0)) {
            existing.evidence = item;
          }
        } else {
          scores.set(item.chunkId, { evidence: item, score: rrf });
        }
      });
    };
    add(lexical, 1.0);
    add(dense, 1.2);

    return Array.from(scores.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, k)
      .map(({ evidence, score }) => ({ ...evidence, score }));
  }
}
