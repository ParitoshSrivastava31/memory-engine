import { MemoryItem, MemoryChunk, ResurfaceOptions, ResurfacedMemory } from '../core/types';
import { MemoryDecayCalculator } from './decay';
import { MemoryGraphBuilder } from './graph';
import { MetadataFilter } from '../retrieval/filter';

export class ResurfacingEngine {
  /**
   * Evaluates memory items across decay curves, importance, and associative bridge degree
   * to select the most valuable forgotten ideas to resurface.
   */
  static selectResurfacingCandidates(
    items: MemoryItem[],
    chunks: MemoryChunk[],
    options?: ResurfaceOptions
  ): ResurfacedMemory[] {
    const limit = options?.limit ?? 5;
    const decayThreshold = options?.decayThreshold ?? 0.45;
    const baseHalfLifeDays = options?.halfLifeDays ?? 30;
    const asOfDate = options?.asOfDate ?? new Date();

    // 1. Filter by metadata if requested
    const eligibleItems = items.filter(item => {
      if (options?.filter && !MetadataFilter.matches(item.metadata, options.filter)) {
        return false;
      }
      return true;
    });

    if (eligibleItems.length === 0) return [];

    // 2. Build graph to discover associative links
    const graph = MemoryGraphBuilder.buildGraph(eligibleItems, chunks, 0.65);
    const degreeMap = new Map<string, Array<{ id: string; similarity: number }>>();

    for (const edge of graph.edges) {
      if (!degreeMap.has(edge.sourceId)) degreeMap.set(edge.sourceId, []);
      if (!degreeMap.has(edge.targetId)) degreeMap.set(edge.targetId, []);
      degreeMap.get(edge.sourceId)!.push({ id: edge.targetId, similarity: edge.similarity });
      degreeMap.get(edge.targetId)!.push({ id: edge.sourceId, similarity: edge.similarity });
    }

    const candidates: ResurfacedMemory[] = [];

    for (const item of eligibleItems) {
      const { retention, daysElapsed } = MemoryDecayCalculator.calculateRetention(item, {
        baseHalfLifeDays,
        asOfDate
      });

      // Filter: only resurface if retention has decayed below threshold
      if (retention > decayThreshold) {
        continue;
      }

      const related = (degreeMap.get(item.id) || [])
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 3)
        .map(r => {
          const matchedItem = items.find(i => i.id === r.id);
          return {
            id: r.id,
            title: matchedItem?.title || matchedItem?.text.slice(0, 40),
            similarity: r.similarity
          };
        });

      // Scoring formula:
      // Decay factor (higher when forgotten) + Importance + Bridge Connectivity Boost
      const decayScore = (1 - retention); // 0.0 to 1.0
      const importanceScore = item.importance || 0.5; // 0.0 to 1.0
      const bridgeScore = options?.boostBridges !== false ? Math.min(1.0, related.length * 0.25) : 0;

      const resurfaceScore = Number((0.5 * decayScore + 0.3 * importanceScore + 0.2 * bridgeScore).toFixed(4));

      // Build explanation
      let reason = `Retention decayed to ${Math.round(retention * 100)}% over ${Math.round(daysElapsed)} days`;
      if (related.length > 0) {
        reason += ` (associatively linked with ${related.length} other saved idea${related.length > 1 ? 's' : ''})`;
      }

      candidates.push({
        item,
        retention,
        daysSinceLastRecall: daysElapsed,
        resurfaceScore,
        resurfaceReason: reason,
        relatedMemories: related
      });
    }

    // Sort by composite resurfacing priority descending
    candidates.sort((a, b) => b.resurfaceScore - a.resurfaceScore);
    return candidates.slice(0, limit);
  }
}
