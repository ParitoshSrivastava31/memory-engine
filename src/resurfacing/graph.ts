import { MemoryItem, MemoryChunk, MemoryGraph, MemoryGraphEdge } from '../core/types';
import { VectorSimilarity } from '../retrieval/dense';

export class MemoryGraphBuilder {
  /**
   * Constructs an associative memory graph connecting memories whose centroid
   * embeddings have a cosine similarity above minSimilarity.
   */
  static buildGraph(
    items: MemoryItem[],
    chunks: MemoryChunk[],
    minSimilarity: number = 0.65
  ): MemoryGraph {
    // 1. Group chunks by itemId to compute centroid embedding for each item
    const itemChunksMap = new Map<string, MemoryChunk[]>();
    for (const chunk of chunks) {
      if (!itemChunksMap.has(chunk.itemId)) {
        itemChunksMap.set(chunk.itemId, []);
      }
      itemChunksMap.get(chunk.itemId)!.push(chunk);
    }

    const itemVectors = new Map<string, number[]>();
    for (const [itemId, itemChunks] of itemChunksMap.entries()) {
      const validChunks = itemChunks.filter(c => c.embedding && c.embedding.length > 0);
      if (validChunks.length === 0) continue;

      const dim = validChunks[0].embedding!.length;
      const centroid = new Array<number>(dim).fill(0);

      for (const c of validChunks) {
        for (let i = 0; i < dim; i++) {
          centroid[i] += c.embedding![i];
        }
      }

      // Normalize centroid
      let norm = 0;
      for (let i = 0; i < dim; i++) {
        centroid[i] /= validChunks.length;
        norm += centroid[i] * centroid[i];
      }
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < dim; i++) {
        centroid[i] /= norm;
      }

      itemVectors.set(itemId, centroid);
    }

    // 2. Compute pairwise similarity edges
    const edges: MemoryGraphEdge[] = [];
    const itemIds = Array.from(itemVectors.keys());

    for (let i = 0; i < itemIds.length; i++) {
      for (let j = i + 1; j < itemIds.length; j++) {
        const idA = itemIds[i];
        const idB = itemIds[j];
        const vecA = itemVectors.get(idA)!;
        const vecB = itemVectors.get(idB)!;

        const sim = VectorSimilarity.cosine(vecA, vecB);
        if (sim >= minSimilarity) {
          edges.push({
            sourceId: idA,
            targetId: idB,
            similarity: Number(sim.toFixed(4)),
            type: 'semantic_similarity'
          });
        }
      }
    }

    // 3. Simple cluster grouping
    const adjacency = new Map<string, Set<string>>();
    for (const edge of edges) {
      if (!adjacency.has(edge.sourceId)) adjacency.set(edge.sourceId, new Set());
      if (!adjacency.has(edge.targetId)) adjacency.set(edge.targetId, new Set());
      adjacency.get(edge.sourceId)!.add(edge.targetId);
      adjacency.get(edge.targetId)!.add(edge.sourceId);
    }

    return {
      nodes: items,
      edges,
      clusters: []
    };
  }
}
