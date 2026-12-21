import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QdrantClient } from '@qdrant/js-client-rest';
import { EmbeddingProvider } from './providers/embedding.provider';

export type VectorPoint = {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
};

@Injectable()
export class QdrantService implements OnModuleInit {
  private readonly logger = new Logger(QdrantService.name);
  private client: QdrantClient | null = null;
  private readonly collection = process.env.QDRANT_COLLECTION || 'dbe_knowledge';

  constructor(private readonly embeddings: EmbeddingProvider) {}

  async onModuleInit() {
    const url = process.env.QDRANT_URL;
    if (!url) {
      this.logger.warn('QDRANT_URL not set — vector search disabled');
      return;
    }
    this.client = new QdrantClient({ url });
    await this.ensureCollection();
  }

  isEnabled(): boolean {
    return this.client !== null;
  }

  private async ensureCollection() {
    if (!this.client) return;
    try {
      const collections = await this.client.getCollections();
      const exists = collections.collections?.some((c) => c.name === this.collection);
      if (!exists) {
        await this.client.createCollection(this.collection, {
          vectors: {
            size: this.embeddings.dimensions(),
            distance: 'Cosine',
          },
        });
        this.logger.log(`Created Qdrant collection ${this.collection}`);
        return;
      }

      const info = await this.client.getCollection(this.collection);
      const configuredVectors = (info.config?.params as any)?.vectors;
      const configuredSize = typeof configuredVectors?.size === 'number'
        ? configuredVectors.size
        : undefined;
      if (configuredSize !== undefined && configuredSize !== this.embeddings.dimensions()) {
        throw new Error(
          `Qdrant collection dimension mismatch: collection=${configuredSize}, provider=${this.embeddings.dimensions()}. Recreate or migrate the collection before indexing.`,
        );
      }
    } catch (err) {
      this.logger.error(`Failed to ensure Qdrant collection: ${err}`);
      if (process.env.NODE_ENV === 'production') throw err;
      this.client = null;
    }
  }

  async upsertPoints(points: VectorPoint[]): Promise<void> {
    if (!this.client || !points.length) return;
    await this.client.upsert(this.collection, {
      wait: true,
      points: points.map((p) => ({
        id: p.id,
        vector: p.vector,
        payload: p.payload,
      })),
    });
  }

  async deleteByDocumentId(documentId: string): Promise<void> {
    if (!this.client) return;
    await this.client.delete(this.collection, {
      wait: true,
      filter: {
        must: [{ key: 'documentId', match: { value: documentId } }],
      },
    });
  }

  async search(
    queryVector: number[],
    limit = 12,
    filter?: Record<string, unknown>,
  ): Promise<Array<{ id: string; score: number; payload: Record<string, unknown> }>> {
    if (!this.client) return [];
    const result = await this.client.search(this.collection, {
      vector: queryVector,
      limit,
      with_payload: true,
      filter: filter as any,
    });
    return result.map((r) => ({
      id: String(r.id),
      score: r.score ?? 0,
      payload: (r.payload || {}) as Record<string, unknown>,
    }));
  }
}
