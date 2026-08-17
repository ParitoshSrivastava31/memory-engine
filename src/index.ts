// Main Engine
export { MemoryEngine } from './core/engine';

// Types & Interfaces
export * from './core/types';
export * from './core/errors';
export * from './core/config';

// Ingestion
export { TextNormalizer, NormalizedText } from './ingestion/normalizer';
export { SemanticChunker, RawChunk } from './ingestion/chunker';
export { MetadataExtractor } from './ingestion/metadata';

// Embeddings
export { OpenAIEmbedder, OpenAIEmbedderOptions } from './embeddings/openai';
export { GeminiEmbedder, GeminiEmbedderOptions } from './embeddings/gemini';
export { MockEmbedder } from './embeddings/mock';

// Storage Adapters
export { InMemoryStorage } from './storage/memory';
export { PgVectorStorage, PgVectorConfig } from './storage/pgvector';

// Retrieval
export { VectorSimilarity } from './retrieval/dense';
export { BM25Index, BM25Doc } from './retrieval/sparse';
export { HybridFusion, RRFOptions } from './retrieval/hybrid';
export { MetadataFilter } from './retrieval/filter';

// Resurfacing
export { MemoryDecayCalculator, DecayOptions } from './resurfacing/decay';
export { MemoryGraphBuilder } from './resurfacing/graph';
export { ResurfacingEngine } from './resurfacing/algorithm';
