export interface BM25Doc {
  id: string;
  tokens: string[];
  length: number;
}

export class BM25Index {
  private k1: number;
  private b: number;
  private docMap: Map<string, BM25Doc> = new Map();
  private invertedIndex: Map<string, Map<string, number>> = new Map(); // term -> (docId -> count)
  private totalLength: number = 0;

  constructor(k1: number = 1.2, b: number = 0.75) {
    this.k1 = k1;
    this.b = b;
  }

  static tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 1);
  }

  addDocument(id: string, text: string): void {
    if (this.docMap.has(id)) {
      this.removeDocument(id);
    }

    const tokens = BM25Index.tokenize(text);
    const doc: BM25Doc = { id, tokens, length: tokens.length };
    this.docMap.set(id, doc);
    this.totalLength += tokens.length;

    const termCounts = new Map<string, number>();
    for (const t of tokens) {
      termCounts.set(t, (termCounts.get(t) || 0) + 1);
    }

    for (const [term, count] of termCounts.entries()) {
      if (!this.invertedIndex.has(term)) {
        this.invertedIndex.set(term, new Map());
      }
      this.invertedIndex.get(term)!.set(id, count);
    }
  }

  removeDocument(id: string): void {
    const doc = this.docMap.get(id);
    if (!doc) return;

    this.totalLength -= doc.length;
    this.docMap.delete(id);

    for (const term of new Set(doc.tokens)) {
      const posting = this.invertedIndex.get(term);
      if (posting) {
        posting.delete(id);
        if (posting.size === 0) {
          this.invertedIndex.delete(term);
        }
      }
    }
  }

  score(queryText: string): Map<string, number> {
    const queryTokens = BM25Index.tokenize(queryText);
    const scores = new Map<string, number>();
    const N = this.docMap.size;
    if (N === 0 || queryTokens.length === 0) return scores;

    const avgDocLength = this.totalLength / N;

    for (const term of queryTokens) {
      const posting = this.invertedIndex.get(term);
      if (!posting) continue;

      const n_q = posting.size; // number of documents containing term
      // Standard Okapi IDF
      const idf = Math.log(1 + (N - n_q + 0.5) / (n_q + 0.5));

      for (const [docId, freq] of posting.entries()) {
        const doc = this.docMap.get(docId)!;
        const numerator = freq * (this.k1 + 1);
        const denominator = freq + this.k1 * (1 - this.b + this.b * (doc.length / (avgDocLength || 1)));
        const termScore = idf * (numerator / denominator);

        scores.set(docId, (scores.get(docId) || 0) + termScore);
      }
    }

    return scores;
  }
}
