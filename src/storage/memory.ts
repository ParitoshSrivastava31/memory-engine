import { MemoryItem, MemoryChunk, StorageAdapter } from '../core/types';
import { VectorSimilarity } from '../retrieval/dense';
import { BM25Index } from '../retrieval/sparse';
import { MetadataFilter } from '../retrieval/filter';

export class InMemoryStorage implements StorageAdapter {
  private items: Map<string, MemoryItem> = new Map();
  private chunks: Map<string, MemoryChunk> = new Map();
  private bm25: BM25Index = new BM25Index();

  async initialize(): Promise<void> {
    // In-memory setup is instant
  }

  async insertItem(item: MemoryItem): Promise<void> {
    this.items.set(item.id, { ...item });
  }

  async insertChunks(chunks: MemoryChunk[]): Promise<void> {
    for (const chunk of chunks) {
      this.chunks.set(chunk.id, { ...chunk });
      this.bm25.addDocument(chunk.id, chunk.text);
    }
  }

  async getItem(id: string): Promise<MemoryItem | null> {
    return this.items.get(id) ?? null;
  }

  async getItems(ids: string[]): Promise<MemoryItem[]> {
    const results: MemoryItem[] = [];
    for (const id of ids) {
      const item = this.items.get(id);
      if (item) results.push(item);
    }
    return results;
  }

  async deleteItem(id: string): Promise<boolean> {
    const existed = this.items.delete(id);
    if (existed) {
      for (const [chunkId, chunk] of this.chunks.entries()) {
        if (chunk.itemId === id) {
          this.chunks.delete(chunkId);
          this.bm25.removeDocument(chunkId);
        }
      }
    }
    return existed;
  }

  async searchDense(
    embedding: number[],
    options: { limit: number; filter?: Record<string, any>; minSimilarity?: number }
  ): Promise<Array<{ chunk: MemoryChunk; score: number }>> {
    const minSim = options.minSimilarity ?? 0.0;
    const scored: Array<{ chunk: MemoryChunk; score: number }> = [];

    for (const chunk of this.chunks.values()) {
      if (!chunk.embedding) continue;
      if (options.filter && !MetadataFilter.matches(chunk.metadata, options.filter)) {
        continue;
      }

      const score = VectorSimilarity.cosine(embedding, chunk.embedding);
      if (score >= minSim) {
        scored.push({ chunk, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit);
  }

  async searchSparse(
    query: string,
    options: { limit: number; filter?: Record<string, any> }
  ): Promise<Array<{ chunk: MemoryChunk; score: number }>> {
    const bm25Scores = this.bm25.score(query);
    const scored: Array<{ chunk: MemoryChunk; score: number }> = [];

    for (const [chunkId, score] of bm25Scores.entries()) {
      const chunk = this.chunks.get(chunkId);
      if (!chunk) continue;
      if (options.filter && !MetadataFilter.matches(chunk.metadata, options.filter)) {
        continue;
      }

      scored.push({ chunk, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit);
  }

  async listAllItems(filter?: Record<string, any>): Promise<MemoryItem[]> {
    const all = Array.from(this.items.values());
    if (!filter || Object.keys(filter).length === 0) {
      return all;
    }
    return all.filter(item => MetadataFilter.matches(item.metadata, filter));
  }

  async listAllChunks(): Promise<MemoryChunk[]> {
    return Array.from(this.chunks.values());
  }

  async updateRecallHistory(itemId: string, recallTime: Date): Promise<void> {
    const item = this.items.get(itemId);
    if (item) {
      item.lastRecalledAt = recallTime;
      item.recallCount += 1;
      item.updatedAt = new Date();
    }
  }

  async close(): Promise<void> {
    this.items.clear();
    this.chunks.clear();
  }
}
