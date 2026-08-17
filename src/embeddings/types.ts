export interface EmbeddingProvider {
  /** Identifier name for logging/debugging */
  readonly name: string;
  /** Vector dimension size */
  readonly dimensions: number;
  /** Embed a single text string */
  embed(text: string): Promise<number[]>;
  /** Embed a batch of text strings efficiently */
  embedBatch(texts: string[]): Promise<number[][]>;
}
