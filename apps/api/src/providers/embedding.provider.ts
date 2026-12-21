export abstract class EmbeddingProvider {
  abstract embed(texts: string[]): Promise<number[][]>;
  abstract dimensions(): number;
}

/** Deterministic local embedding for offline tests and CI. Not for production semantic quality. */
export class MockEmbeddingProvider extends EmbeddingProvider {
  dimensions(): number {
    return 384;
  }

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.hashEmbed(text));
  }

  private hashEmbed(text: string): number[] {
    const dim = this.dimensions();
    const vec = new Array(dim).fill(0);
    const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim();
    for (let i = 0; i < normalized.length; i++) {
      const code = normalized.charCodeAt(i);
      const idx = (code * 31 + i * 17) % dim;
      vec[idx] += ((code % 13) - 6) / 6;
    }
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
    return vec.map((v) => v / norm);
  }
}

/** OpenAI-compatible embeddings endpoint. */
export class OpenAICompatibleEmbeddingProvider extends EmbeddingProvider {
  dimensions(): number {
    return Number(process.env.AI_EMBEDDING_DIMS || 1536);
  }

  async embed(texts: string[]): Promise<number[][]> {
    const baseUrl = process.env.AI_BASE_URL;
    const apiKey = process.env.AI_API_KEY;
    const model = process.env.AI_EMBEDDING_MODEL;
    if (!baseUrl || !apiKey || !model) {
      throw new Error('Embedding provider configuration is incomplete');
    }
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, input: texts }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      throw new Error(`Embedding provider returned ${response.status}`);
    }
    const payload: any = await response.json();
    const data = payload?.data;
    if (!Array.isArray(data) || data.length !== texts.length) {
      throw new Error('Embedding provider returned unexpected payload');
    }
    return data
      .sort((a: any, b: any) => a.index - b.index)
      .map((item: any) => item.embedding as number[]);
  }
}
