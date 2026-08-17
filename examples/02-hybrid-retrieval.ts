import { MemoryEngine } from '../src/core/engine';

async function main() {
  console.log('--- Example 02: Dense vs Sparse vs Hybrid RRF ---');

  const engine = new MemoryEngine();

  await engine.ingest({
    id: 'doc_1',
    title: 'Consensus in Distributed Systems',
    text: 'Raft consensus algorithm uses randomized timers for leader election and state machine log replication.'
  });

  await engine.ingest({
    id: 'doc_2',
    title: 'Paxos vs Raft Comparison',
    text: 'While Paxos is notoriously difficult to understand, Raft was designed specifically for understandability.'
  });

  const query = 'Raft algorithm';

  console.log(`\nQuery: "${query}"`);

  const dense = await engine.search({ query, mode: 'dense', limit: 2 });
  console.log(`\nDense Vector Search Top Hit: ${dense.hits[0]?.item.title} (Score: ${dense.hits[0]?.score})`);

  const sparse = await engine.search({ query, mode: 'sparse', limit: 2 });
  console.log(`Sparse BM25 Search Top Hit: ${sparse.hits[0]?.item.title} (Score: ${sparse.hits[0]?.score})`);

  const hybrid = await engine.search({ query, mode: 'hybrid', limit: 2 });
  console.log(`Hybrid RRF Search Top Hit: ${hybrid.hits[0]?.item.title} (Score: ${hybrid.hits[0]?.score})`);
}

main().catch(console.error);
