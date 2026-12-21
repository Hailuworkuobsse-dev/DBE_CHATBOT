import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { Evidence } from './providers/ai.provider';
import { EmbeddingProvider } from './providers/embedding.provider';
import { QdrantService } from './qdrant.service';
import { AccessPrincipal, resolveRetrievalScope, RetrievalScope } from './auth/abac';
import { expandMixedQuery, normalizeQuery } from './language/amharic.normalize';

/** Hybrid retrieval with ABAC scope, effective dates, and mixed-language query expansion. */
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
    principal?: AccessPrincipal | null,
    channel?: string,
  ): Promise<Evidence[]> {
    const scope = resolveRetrievalScope(principal, { channel });
    const expanded = expandMixedQuery(normalizeQuery(query));

    const [lexical, dense] = await Promise.all([
      this.lexicalSearch(expanded, language, scope),
      this.denseSearch(expanded, language, scope),
    ]);

    const fused = this.fuseResults(lexical, dense, 10);
    this.logger.debug(
      `Hybrid retrieval staff=${scope.staff} lexical=${lexical.length} dense=${dense.length} fused=${fused.length}`,
    );
    return fused;
  }

  private effectiveDateFilter(now: Date) {
    return {
      AND: [
        { OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: now } }] },
        { OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }] },
      ],
    };
  }

  private async lexicalSearch(query: string, language: string, scope: RetrievalScope): Promise<Evidence[]> {
    const terms = query
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 2)
      .slice(0, 10);
    if (!terms.length) return [];

    const now = new Date();
    const sourceFilter: any = {
      status: 'VERIFIED',
      ...this.effectiveDateFilter(now),
    };
    if (scope.departmentFilter?.length) {
      sourceFilter.OR = [
        { ownerDept: null },
        { ownerDept: { in: scope.departmentFilter } },
      ];
    }

    const where = {
      approved: true,
      language,
      document: {
        visibility: { in: scope.visibilities },
        source: sourceFilter,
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

  private async denseSearch(query: string, language: string, scope: RetrievalScope): Promise<Evidence[]> {
    if (!this.qdrant.isEnabled()) return [];

    try {
      const [queryVec] = await this.embeddings.embed([query]);
      const should: any[] = scope.visibilities.map((v) => ({
        key: 'visibility',
        match: { value: v },
      }));
      const must: any[] = [
        { key: 'approved', match: { value: true } },
        { key: 'language', match: { value: language } },
        { key: 'sourceStatus', match: { value: 'VERIFIED' } },
      ];
      if (scope.departmentFilter?.length) {
        // Apply department scope in Qdrant before ranking so out-of-scope hits
        // cannot crowd relevant evidence out of the top-k result set.
        must.push({
          should: [
            { is_empty: { key: 'ownerDept' } },
            ...scope.departmentFilter.map((department) => ({
              key: 'ownerDept',
              match: { value: department },
            })),
          ],
        });
      }

      const hits = await this.qdrant.search(queryVec, 12, {
        must,
        should,
        minimum_should_match: 1,
      });
      if (!hits.length) return [];

      const chunkIds = hits.map((h) => String(h.payload.chunkId || h.id));
      const now = new Date();
      const sourceFilter: any = {
        status: 'VERIFIED',
        ...this.effectiveDateFilter(now),
      };
      if (scope.departmentFilter?.length) {
        sourceFilter.OR = [
          { ownerDept: null },
          { ownerDept: { in: scope.departmentFilter } },
        ];
      }

      const rows = await this.prisma.knowledgeChunk.findMany({
        where: {
          id: { in: chunkIds },
          approved: true,
          document: {
            visibility: { in: scope.visibilities },
            source: sourceFilter,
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
