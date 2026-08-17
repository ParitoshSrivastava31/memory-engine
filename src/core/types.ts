export type ID = string;

export interface IngestInput {
  /** Unique identifier for the memory item (e.g. reel_123, note_abc, doc_xyz) */
  id?: string;
  /** Raw text content (transcript, note, article, OCR caption, etc.) */
  text: string;
  /** Optional title or headline */
  title?: string;
  /** Arbitrary structured metadata for filtering (source, tags, author, date, etc.) */
  metadata?: Record<string, any>;
  /** Optional original creation or capture date (defaults to now) */
  createdAt?: Date | string;
  /** Importance score (0.0 to 1.0) indicating inherent user priority (default: 0.5) */
  importance?: number;
}

export interface MemoryItem {
  id: string;
  text: string;
  title?: string;
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
  lastRecalledAt: Date;
  recallCount: number;
  importance: number;
  chunkCount: number;
  hash: string;
}

export interface MemoryChunk {
  id: string;
  itemId: string;
  index: number;
  text: string;
  embedding?: number[];
  metadata: Record<string, any>;
  tokenEstimate: number;
  createdAt: Date;
}

export interface IngestResult {
  itemId: string;
  chunkCount: number;
  tokensProcessed: number;
  embeddingDimensions: number;
  item: MemoryItem;
}

export type SearchMode = 'dense' | 'sparse' | 'hybrid';

export interface SearchQuery {
  /** The natural language query or concept */
  query: string;
  /** Number of results to return (default: 10) */
  limit?: number;
  /** Search mode: dense vector, sparse lexical (BM25), or hybrid RRF (default: hybrid) */
  mode?: SearchMode;
  /** Minimum similarity threshold (0.0 to 1.0) for dense vector search (default: 0.0) */
  minSimilarity?: number;
  /** Metadata key-value filters */
  filter?: Record<string, any>;
  /** Weight for dense vector search in hybrid mode (default: 0.7) */
  denseWeight?: number;
  /** Weight for sparse lexical search in hybrid mode (default: 0.3) */
  sparseWeight?: number;
  /** Constant k for Reciprocal Rank Fusion (default: 60) */
  rrfK?: number;
}

export interface ChunkMatch {
  chunk: MemoryChunk;
  score: number;
  denseScore?: number;
  sparseScore?: number;
  rank?: number;
}

export interface SearchHit {
  item: MemoryItem;
  bestChunk: MemoryChunk;
  matchedChunks: ChunkMatch[];
  score: number;
  mode: SearchMode;
}

export interface SearchResult {
  query: string;
  mode: SearchMode;
  totalHits: number;
  tookMs: number;
  hits: SearchHit[];
}

export interface ResurfaceOptions {
  /** Maximum number of forgotten memories to resurface (default: 5) */
  limit?: number;
  /** Retention decay threshold (0.0 to 1.0). Memories with retention below this are candidates (default: 0.4) */
  decayThreshold?: number;
  /** Base half-life in days before retention drops to 50% without review (default: 30) */
  halfLifeDays?: number;
  /** Filter by metadata tags, sources, etc. */
  filter?: Record<string, any>;
  /** Boost memories that act as semantic bridges between distant clusters (default: true) */
  boostBridges?: boolean;
  /** Current reference date for decay calculation (default: now) */
  asOfDate?: Date;
}

export interface ResurfacedMemory {
  item: MemoryItem;
  /** Current calculated retention probability based on Ebbinghaus forgetting curve (0.0 to 1.0) */
  retention: number;
  /** Days elapsed since item was last recalled/viewed */
  daysSinceLastRecall: number;
  /** Composite resurfacing priority score */
  resurfaceScore: number;
  /** Reason explaining why this memory was resurfaced */
  resurfaceReason: string;
  /** Associative related memories found in the graph */
  relatedMemories?: Array<{ id: string; title?: string; similarity: number }>;
}

export interface MemoryGraphEdge {
  sourceId: string;
  targetId: string;
  similarity: number;
  type: 'semantic_similarity' | 'temporal_proximity' | 'shared_tag';
}

export interface MemoryGraph {
  nodes: MemoryItem[];
  edges: MemoryGraphEdge[];
  clusters: MemoryCluster[];
}

export interface MemoryCluster {
  clusterId: string;
  label: string;
  itemIds: string[];
  centroid?: number[];
}

export interface StorageAdapter {
  initialize(): Promise<void>;
  insertItem(item: MemoryItem): Promise<void>;
  insertChunks(chunks: MemoryChunk[]): Promise<void>;
  getItem(id: string): Promise<MemoryItem | null>;
  getItems(ids: string[]): Promise<MemoryItem[]>;
  deleteItem(id: string): Promise<boolean>;
  searchDense(embedding: number[], options: { limit: number; filter?: Record<string, any>; minSimilarity?: number }): Promise<Array<{ chunk: MemoryChunk; score: number }>>;
  searchSparse(query: string, options: { limit: number; filter?: Record<string, any> }): Promise<Array<{ chunk: MemoryChunk; score: number }>>;
  listAllItems(filter?: Record<string, any>): Promise<MemoryItem[]>;
  listAllChunks(): Promise<MemoryChunk[]>;
  updateRecallHistory(itemId: string, recallTime: Date): Promise<void>;
  close?(): Promise<void>;
}

export interface EmbeddingProvider {
  name: string;
  dimensions: number;
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}

export interface ChunkingConfig {
  maxChunkSizeChars?: number;
  chunkOverlapChars?: number;
  separator?: string;
}

export interface MemoryEngineConfig {
  storage?: StorageAdapter | { type: 'memory' } | { type: 'pgvector'; connectionString?: string; poolConfig?: any };
  embedding?: EmbeddingProvider | { provider: 'mock'; dimensions?: number } | { provider: 'openai'; apiKey?: string; model?: string } | { provider: 'gemini'; apiKey?: string; model?: string };
  chunking?: ChunkingConfig;
  defaultTopK?: number;
  resurfaceHalfLifeDays?: number;
}
