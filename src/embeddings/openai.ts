import { EmbeddingProvider } from './types';
import { EmbeddingError } from '../core/errors';

export interface OpenAIEmbedderOptions {
  apiKey?: string;
  model?: 'text-embedding-3-small' | 'text-embedding-3-large' | 'text-embedding-ada-002' | string;
  dimensions?: number;
  baseUrl?: string;
  maxBatchSize?: number;
}

export class OpenAIEmbedder implements EmbeddingProvider {
  readonly name = 'openai';
  readonly dimensions: number;
  private apiKey: string;
  private model: string;
  private baseUrl: string;
  private maxBatchSize: number;

  constructor(options?: OpenAIEmbedderOptions) {
    this.apiKey = options?.apiKey || process.env.OPENAI_API_KEY || '';
    if (!this.apiKey) {
      throw new EmbeddingError('OpenAI API key is missing. Pass it to OpenAIEmbedder or set OPENAI_API_KEY.', 'openai');
    }
    this.model = options?.model || 'text-embedding-3-small';
    this.dimensions = options?.dimensions || (this.model === 'text-embedding-3-large' ? 3072 : 1536);
    this.baseUrl = options?.baseUrl || 'https://api.openai.com/v1';
    this.maxBatchSize = options?.maxBatchSize || 64;
  }

  async embed(text: string): Promise<number[]> {
    const results = await this.embedBatch([text]);
    return results[0];
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const batches: string[][] = [];
    for (let i = 0; i < texts.length; i += this.maxBatchSize) {
      batches.push(texts.slice(i, i + this.maxBatchSize));
    }

    const allEmbeddings: number[][] = [];

    for (const batch of batches) {
      const sanitizedBatch = batch.map(t => t.replace(/\n/g, ' ').trim() || 'empty');
      const response = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          input: sanitizedBatch,
          ...(this.model.startsWith('text-embedding-3') && this.dimensions ? { dimensions: this.dimensions } : {})
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new EmbeddingError(`OpenAI API error (${response.status}): ${errorText}`, 'openai', errorText);
      }

      const json = await response.json() as { data: Array<{ embedding: number[]; index: number }> };
      const sorted = json.data.sort((a, b) => a.index - b.index);
      for (const item of sorted) {
        allEmbeddings.push(item.embedding);
      }
    }

    return allEmbeddings;
  }
}
