import { EmbeddingProvider } from './types';

/**
 * Deterministic, zero-dependency embedding provider.
 * Uses character N-gram (3-gram, 4-gram) and token frequency projection
 * onto an L2-normalized unit hypersphere.
 * Phrases sharing semantic stems and vocabulary produce high cosine similarity.
 */
export class MockEmbedder implements EmbeddingProvider {
  readonly name = 'mock';
  readonly dimensions: number;

  constructor(dimensions: number = 128) {
    this.dimensions = dimensions;
  }

  private hashString(str: string): number {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash);
  }

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.dimensions).fill(0);
    const clean = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
    const tokens = clean.split(/\s+/).filter(Boolean);

    if (tokens.length === 0) {
      vector[0] = 1.0;
      return vector;
    }

    // 1. Project individual word tokens & character n-grams
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];

      // Exact token hash
      const hToken = this.hashString(token) % this.dimensions;
      vector[hToken] += 2.0;

      // Stem / character 3-grams & 4-grams (captures negotiate/negotiation, real estate, house/housing)
      if (token.length >= 3) {
        for (let j = 0; j <= token.length - 3; j++) {
          const gram3 = token.slice(j, j + 3);
          const hGram = this.hashString(gram3) % this.dimensions;
          vector[hGram] += 0.8;
        }
      }

      // Word bigrams
      if (i < tokens.length - 1) {
        const bigram = token + '_' + tokens[i + 1];
        const hBigram = this.hashString(bigram) % this.dimensions;
        vector[hBigram] += 2.5;
      }
    }

    // L2 Normalize
    let norm = 0;
    for (let i = 0; i < this.dimensions; i++) {
      norm += vector[i] * vector[i];
    }
    norm = Math.sqrt(norm) || 1;

    for (let i = 0; i < this.dimensions; i++) {
      vector[i] = Number((vector[i] / norm).toFixed(6));
    }

    return vector;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map(t => this.embed(t)));
  }
}
