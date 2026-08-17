import { ChunkingConfig, MemoryEngineConfig } from './types';

export const DEFAULT_CHUNKING_CONFIG: Required<ChunkingConfig> = {
  maxChunkSizeChars: 1200,
  chunkOverlapChars: 150,
  separator: '\n\n'
};

export const DEFAULT_CONFIG: {
  defaultTopK: number;
  resurfaceHalfLifeDays: number;
  rrfK: number;
  denseWeight: number;
  sparseWeight: number;
  defaultDecayThreshold: number;
} = {
  defaultTopK: 10,
  resurfaceHalfLifeDays: 30,
  rrfK: 60,
  denseWeight: 0.7,
  sparseWeight: 0.3,
  defaultDecayThreshold: 0.4
};
