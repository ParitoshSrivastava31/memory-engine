import { EmbeddingProvider } from './types';
import { EmbeddingError } from '../core/errors';

export interface GeminiEmbedderOptions {
  apiKey?: string;
  model?: string;
}

export class GeminiEmbedder implements EmbeddingProvider {
  readonly name = 'gemini';
  readonly dimensions = 768; // text-embedding-004 default
  private apiKey: string;
  private model: string;

  constructor(options?: GeminiEmbedderOptions) {
    this.apiKey = options?.apiKey || process.env.GEMINI_API_KEY || '';
    if (!this.apiKey) {
      throw new EmbeddingError('Gemini API key is missing. Pass it to GeminiEmbedder or set GEMINI_API_KEY.', 'gemini');
    }
    this.model = options?.model || 'text-embedding-004';
  }

  async embed(text: string): Promise<number[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${this.apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${this.model}`,
        content: { parts: [{ text: text.trim() || ' ' }] }
      })
    });

    if (!res.ok) {
      const err = await res.text();
      throw new EmbeddingError(`Gemini API error (${res.status}): ${err}`, 'gemini', err);
    }

    const data = await res.json() as { embedding: { values: number[] } };
    return data.embedding.values;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:batchEmbedContents?key=${this.apiKey}`;
    
    const requests = texts.map(t => ({
      model: `models/${this.model}`,
      content: { parts: [{ text: t.trim() || ' ' }] }
    }));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests })
    });

    if (!res.ok) {
      const err = await res.text();
      throw new EmbeddingError(`Gemini Batch API error (${res.status}): ${err}`, 'gemini', err);
    }

    const data = await res.json() as { embeddings: Array<{ values: number[] }> };
    return data.embeddings.map(e => e.values);
  }
}
