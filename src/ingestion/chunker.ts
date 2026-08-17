import { ChunkingConfig } from '../core/types';
import { DEFAULT_CHUNKING_CONFIG } from '../core/config';

export interface RawChunk {
  index: number;
  text: string;
  tokenEstimate: number;
  startOffset: number;
  endOffset: number;
}

export class SemanticChunker {
  private config: Required<ChunkingConfig>;

  constructor(config?: ChunkingConfig) {
    this.config = {
      maxChunkSizeChars: config?.maxChunkSizeChars ?? DEFAULT_CHUNKING_CONFIG.maxChunkSizeChars,
      chunkOverlapChars: config?.chunkOverlapChars ?? DEFAULT_CHUNKING_CONFIG.chunkOverlapChars,
      separator: config?.separator ?? DEFAULT_CHUNKING_CONFIG.separator
    };
  }

  /**
   * Estimates token count (~4 characters per token in English).
   */
  static estimateTokens(text: string): number {
    return Math.max(1, Math.ceil(text.length / 4));
  }

  /**
   * Splits text recursively along natural semantic boundaries (paragraphs -> sentences -> words)
   * while maintaining an overlap window to preserve contextual continuity.
   */
  chunk(text: string): RawChunk[] {
    if (!text || text.trim().length === 0) {
      return [];
    }

    const { maxChunkSizeChars, chunkOverlapChars } = this.config;

    // If text is already small enough, return as single chunk
    if (text.length <= maxChunkSizeChars) {
      return [{
        index: 0,
        text: text.trim(),
        tokenEstimate: SemanticChunker.estimateTokens(text),
        startOffset: 0,
        endOffset: text.length
      }];
    }

    const paragraphs = text.split(/\n\n+/);
    const rawSegments: string[] = [];

    for (const para of paragraphs) {
      if (para.length <= maxChunkSizeChars) {
        rawSegments.push(para);
      } else {
        // Split paragraph into sentences
        const sentences = para.split(/(?<=[.!?])\s+/);
        for (const s of sentences) {
          if (s.length <= maxChunkSizeChars) {
            rawSegments.push(s);
          } else {
            // Split long sentence into word chunks
            const words = s.split(/\s+/);
            let current = '';
            for (const w of words) {
              if ((current + ' ' + w).length <= maxChunkSizeChars) {
                current = current ? current + ' ' + w : w;
              } else {
                if (current) rawSegments.push(current);
                current = w;
              }
            }
            if (current) rawSegments.push(current);
          }
        }
      }
    }

    // Now merge segments into chunks of maximum size with overlap
    const chunks: RawChunk[] = [];
    let currentChunkText = '';
    let currentStartOffset = 0;
    let chunkIndex = 0;

    for (let i = 0; i < rawSegments.length; i++) {
      const segment = rawSegments[i].trim();
      if (!segment) continue;

      if (!currentChunkText) {
        currentChunkText = segment;
      } else if ((currentChunkText + '\n\n' + segment).length <= maxChunkSizeChars) {
        currentChunkText += '\n\n' + segment;
      } else {
        // Emit current chunk
        chunks.push({
          index: chunkIndex++,
          text: currentChunkText,
          tokenEstimate: SemanticChunker.estimateTokens(currentChunkText),
          startOffset: currentStartOffset,
          endOffset: currentStartOffset + currentChunkText.length
        });

        // Compute overlap for next chunk
        let overlapText = '';
        if (chunkOverlapChars > 0 && currentChunkText.length > chunkOverlapChars) {
          const tail = currentChunkText.slice(-chunkOverlapChars);
          const firstSpace = tail.indexOf(' ');
          overlapText = firstSpace !== -1 ? tail.slice(firstSpace + 1) : tail;
        }

        currentStartOffset += currentChunkText.length - overlapText.length;
        currentChunkText = overlapText ? overlapText + '\n\n' + segment : segment;
      }
    }

    if (currentChunkText) {
      chunks.push({
        index: chunkIndex++,
        text: currentChunkText,
        tokenEstimate: SemanticChunker.estimateTokens(currentChunkText),
        startOffset: currentStartOffset,
        endOffset: currentStartOffset + currentChunkText.length
      });
    }

    return chunks;
  }
}
