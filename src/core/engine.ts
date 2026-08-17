import {
  IngestInput,
  IngestResult,
  MemoryItem,
  MemoryChunk,
  SearchQuery,
  SearchResult,
  SearchHit,
  ChunkMatch,
  ResurfaceOptions,
  ResurfacedMemory,
  MemoryGraph,
  StorageAdapter,
  EmbeddingProvider,
  MemoryEngineConfig
} from './types';
import { IngestionError, ValidationError } from './errors';
import { DEFAULT_CONFIG } from './config';
import { TextNormalizer } from '../ingestion/normalizer';
import { SemanticChunker } from '../ingestion/chunker';
import { MetadataExtractor } from '../ingestion/metadata';
import { MockEmbedder } from '../embeddings/mock';
import { OpenAIEmbedder } from '../embeddings/openai';
import { GeminiEmbedder } from '../embeddings/gemini';
import { InMemoryStorage } from '../storage/memory';
import { PgVectorStorage } from '../storage/pgvector';
import { HybridFusion } from '../retrieval/hybrid';
import { ResurfacingEngine } from '../resurfacing/algorithm';
import { MemoryGraphBuilder } from '../resurfacing/graph';

export class MemoryEngine {
  private storage: StorageAdapter;
  private embedder: EmbeddingProvider;
  private chunker: SemanticChunker;
  private initialized = false;

  constructor(config?: MemoryEngineConfig) {
    // 1. Resolve Storage Adapter
    if (!config?.storage || (typeof config.storage === 'object' && 'type' in config.storage && config.storage.type === 'memory')) {
      this.storage = new InMemoryStorage();
    } else if (typeof config.storage === 'object' && 'type' in config.storage && config.storage.type === 'pgvector') {
      this.storage = new PgVectorStorage(config.storage);
    } else {
      this.storage = config.storage as StorageAdapter;
    }

    // 2. Resolve Embedding Provider
    if (!config?.embedding || (typeof config.embedding === 'object' && 'provider' in config.embedding && config.embedding.provider === 'mock')) {
      this.embedder = new MockEmbedder(config?.embedding && 'dimensions' in config.embedding ? config.embedding.dimensions : 128);
    } else if (typeof config.embedding === 'object' && 'provider' in config.embedding && config.embedding.provider === 'openai') {
      this.embedder = new OpenAIEmbedder(config.embedding);
    } else if (typeof config.embedding === 'object' && 'provider' in config.embedding && config.embedding.provider === 'gemini') {
      this.embedder = new GeminiEmbedder(config.embedding);
    } else {
      this.embedder = config.embedding as EmbeddingProvider;
    }

    // 3. Chunking Configuration
    this.chunker = new SemanticChunker(config?.chunking);
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.storage.initialize();
      this.initialized = true;
    }
  }

  /**
   * Ingests a raw text memory item, chunks it, generates vector embeddings,
   * extracts metadata, and stores it in the persistent or in-memory backend.
   */
  async ingest(input: IngestInput): Promise<IngestResult> {
    if (!input || !input.text || typeof input.text !== 'string' || input.text.trim().length === 0) {
      throw new ValidationError('IngestInput must contain non-empty text.', 'text');
    }

    await this.ensureInitialized();

    const normalized = TextNormalizer.normalize(input.text);
    const rawChunks = this.chunker.chunk(normalized.cleanText);
    const contentHash = MetadataExtractor.generateHash(normalized.cleanText);
    const autoKeywords = MetadataExtractor.extractKeywords(normalized.cleanText);

    const itemId = input.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = input.createdAt ? new Date(input.createdAt) : new Date();

    const mergedMetadata = {
      ...(input.metadata || {}),
      autoTags: Array.from(new Set([...(normalized.extractedTags || []), ...autoKeywords])),
      wordCount: normalized.wordCount,
      extractedUrls: normalized.extractedUrls
    };

    const item: MemoryItem = {
      id: itemId,
      text: normalized.cleanText,
      title: input.title,
      metadata: mergedMetadata,
      createdAt,
      updatedAt: new Date(),
      lastRecalledAt: createdAt,
      recallCount: 0,
      importance: input.importance ?? 0.5,
      chunkCount: rawChunks.length,
      hash: contentHash
    };

    // Generate embeddings in batch for all chunks
    const chunkTexts = rawChunks.map(rc => rc.text);
    const embeddings = await this.embedder.embedBatch(chunkTexts);

    const chunks: MemoryChunk[] = rawChunks.map((rc, idx) => ({
      id: `${itemId}_chunk_${idx}`,
      itemId,
      index: idx,
      text: rc.text,
      embedding: embeddings[idx],
      metadata: mergedMetadata,
      tokenEstimate: rc.tokenEstimate,
      createdAt
    }));

    // Store item and its associated chunks
    await this.storage.insertItem(item);
    await this.storage.insertChunks(chunks);

    const totalTokens = chunks.reduce((sum, c) => sum + c.tokenEstimate, 0);

    return {
      itemId,
      chunkCount: chunks.length,
      tokensProcessed: totalTokens,
      embeddingDimensions: this.embedder.dimensions,
      item
    };
  }

  /**
   * Ingests multiple memory items concurrently.
   */
  async ingestBatch(inputs: IngestInput[]): Promise<IngestResult[]> {
    const results: IngestResult[] = [];
    for (const input of inputs) {
      const res = await this.ingest(input);
      results.push(res);
    }
    return results;
  }

  /**
   * Searches memories using hybrid vector + lexical search, pure dense semantic search,
   * or pure sparse BM25 search.
   */
  async search(queryInput: SearchQuery | string): Promise<SearchResult> {
    const startTime = Date.now();
    await this.ensureInitialized();

    const queryObj: SearchQuery = typeof queryInput === 'string'
      ? { query: queryInput }
      : queryInput;

    if (!queryObj.query || typeof queryObj.query !== 'string' || queryObj.query.trim().length === 0) {
      throw new ValidationError('Search query must be non-empty.', 'query');
    }

    const limit = queryObj.limit ?? DEFAULT_CONFIG.defaultTopK;
    const mode = queryObj.mode ?? 'hybrid';
    const filter = queryObj.filter;

    let matchedChunks: ChunkMatch[] = [];

    if (mode === 'dense') {
      const queryVector = await this.embedder.embed(queryObj.query);
      const dense = await this.storage.searchDense(queryVector, {
        limit,
        filter,
        minSimilarity: queryObj.minSimilarity
      });
      matchedChunks = dense.map(d => ({
        chunk: d.chunk,
        score: d.score,
        denseScore: d.score
      }));
    } else if (mode === 'sparse') {
      const sparse = await this.storage.searchSparse(queryObj.query, { limit, filter });
      matchedChunks = sparse.map(s => ({
        chunk: s.chunk,
        score: s.score,
        sparseScore: s.score
      }));
    } else {
      // Hybrid Search: Vector Dense + BM25 Sparse fused via RRF
      const queryVector = await this.embedder.embed(queryObj.query);
      const [denseResults, sparseResults] = await Promise.all([
        this.storage.searchDense(queryVector, { limit: limit * 2, filter, minSimilarity: queryObj.minSimilarity }),
        this.storage.searchSparse(queryObj.query, { limit: limit * 2, filter })
      ]);

      const denseMatches: ChunkMatch[] = denseResults.map(d => ({ chunk: d.chunk, score: d.score }));
      const sparseMatches: ChunkMatch[] = sparseResults.map(s => ({ chunk: s.chunk, score: s.score }));

      matchedChunks = HybridFusion.fuseRRF(denseMatches, sparseMatches, {
        k: queryObj.rrfK ?? DEFAULT_CONFIG.rrfK,
        denseWeight: queryObj.denseWeight ?? DEFAULT_CONFIG.denseWeight,
        sparseWeight: queryObj.sparseWeight ?? DEFAULT_CONFIG.sparseWeight
      }).slice(0, limit);
    }

    // Group chunk matches by parent item
    const itemIds = Array.from(new Set(matchedChunks.map(m => m.chunk.itemId)));
    const parentItems = await this.storage.getItems(itemIds);
    const itemMap = new Map<string, MemoryItem>(parentItems.map(item => [item.id, item]));

    const hitsMap = new Map<string, SearchHit>();

    for (const match of matchedChunks) {
      const parent = itemMap.get(match.chunk.itemId);
      if (!parent) continue;

      if (!hitsMap.has(parent.id)) {
        hitsMap.set(parent.id, {
          item: parent,
          bestChunk: match.chunk,
          matchedChunks: [match],
          score: match.score,
          mode
        });
      } else {
        const hit = hitsMap.get(parent.id)!;
        hit.matchedChunks.push(match);
        if (match.score > hit.score) {
          hit.score = match.score;
          hit.bestChunk = match.chunk;
        }
      }
    }

    const hits = Array.from(hitsMap.values()).sort((a, b) => b.score - a.score).slice(0, limit);

    return {
      query: queryObj.query,
      mode,
      totalHits: hits.length,
      tookMs: Date.now() - startTime,
      hits
    };
  }

  /**
   * Resurfaces forgotten memories using Ebbinghaus decay curves and associative link graph.
   */
  async resurface(options?: ResurfaceOptions): Promise<ResurfacedMemory[]> {
    await this.ensureInitialized();
    const [items, chunks] = await Promise.all([
      this.storage.listAllItems(options?.filter),
      this.storage.listAllChunks()
    ]);

    return ResurfacingEngine.selectResurfacingCandidates(items, chunks, options);
  }

  /**
   * Builds and returns the associative semantic memory graph.
   */
  async getGraph(options?: { minSimilarity?: number }): Promise<MemoryGraph> {
    await this.ensureInitialized();
    const [items, chunks] = await Promise.all([
      this.storage.listAllItems(),
      this.storage.listAllChunks()
    ]);

    return MemoryGraphBuilder.buildGraph(items, chunks, options?.minSimilarity ?? 0.65);
  }

  /**
   * Records a user recall event for a memory, resetting its forgetting curve.
   */
  async recordRecall(itemId: string): Promise<void> {
    await this.ensureInitialized();
    await this.storage.updateRecallHistory(itemId, new Date());
  }

  /**
   * Retrieves a memory item by ID.
   */
  async getItem(id: string): Promise<MemoryItem | null> {
    await this.ensureInitialized();
    return this.storage.getItem(id);
  }

  /**
   * Deletes a memory item and all its associated chunks.
   */
  async delete(id: string): Promise<boolean> {
    await this.ensureInitialized();
    return this.storage.deleteItem(id);
  }

  /**
   * Closes any open connections to databases.
   */
  async close(): Promise<void> {
    if (this.storage.close) {
      await this.storage.close();
    }
  }
}
