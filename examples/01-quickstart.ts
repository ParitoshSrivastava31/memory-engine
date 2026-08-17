import { MemoryEngine } from '../src/core/engine';

async function main() {
  console.log('--- Example 01: Quickstart ---');

  // Initialize engine with in-memory store and mock embeddings (zero external setup)
  const engine = new MemoryEngine();

  // 1. Ingest content
  await engine.ingest({
    id: 'reel_salary_101',
    title: 'Salary Negotiation Tactics',
    text: 'When negotiating salary, frame it like buying a house. Both sides want the deal to close smoothly without resentment.',
    metadata: { source: 'instagram', author: 'chris_negotiation' }
  });

  // 2. Semantic Search
  const results = await engine.search('buying real estate salary advice');

  console.log(`Found ${results.totalHits} matching memory in ${results.tookMs}ms:`);
  for (const hit of results.hits) {
    console.log(`- [${hit.item.id}] ${hit.item.title} (Score: ${hit.score})`);
    console.log(`  Snippet: "${hit.bestChunk.text}"`);
  }
}

main().catch(console.error);
