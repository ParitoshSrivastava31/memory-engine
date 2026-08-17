import { ChunkMatch } from '../core/types';

export interface RRFOptions {
  k?: number;
  denseWeight?: number;
  sparseWeight?: number;
}

export class HybridFusion {
  /**
   * Combines dense vector rankings and sparse BM25 rankings using
   * Reciprocal Rank Fusion (RRF).
   * Formula: RRF(d) = w_dense / (k + rank_dense) + w_sparse / (k + rank_sparse)
   */
  static fuseRRF(
    denseMatches: ChunkMatch[],
    sparseMatches: ChunkMatch[],
    options?: RRFOptions
  ): ChunkMatch[] {
    const k = options?.k ?? 60;
    const denseWeight = options?.denseWeight ?? 0.7;
    const sparseWeight = options?.sparseWeight ?? 0.3;

    const scoreMap = new Map<string, {
      chunk: ChunkMatch['chunk'];
      denseScore: number;
      sparseScore: number;
      rrfScore: number;
    }>();

    // 1. Process dense rankings
    denseMatches.forEach((match, rank) => {
      const rrf = denseWeight / (k + (rank + 1));
      scoreMap.set(match.chunk.id, {
        chunk: match.chunk,
        denseScore: match.score,
        sparseScore: 0,
        rrfScore: rrf
      });
    });

    // 2. Process sparse rankings
    sparseMatches.forEach((match, rank) => {
      const rrf = sparseWeight / (k + (rank + 1));
      if (scoreMap.has(match.chunk.id)) {
        const existing = scoreMap.get(match.chunk.id)!;
        existing.sparseScore = match.score;
        existing.rrfScore += rrf;
      } else {
        scoreMap.set(match.chunk.id, {
          chunk: match.chunk,
          denseScore: 0,
          sparseScore: match.score,
          rrfScore: rrf
        });
      }
    });

    // 3. Sort by total RRF score descending
    const results = Array.from(scoreMap.values())
      .sort((a, b) => b.rrfScore - a.rrfScore)
      .map((item, idx) => ({
        chunk: item.chunk,
        score: Number(item.rrfScore.toFixed(6)),
        denseScore: item.denseScore,
        sparseScore: item.sparseScore,
        rank: idx + 1
      }));

    return results;
  }
}
