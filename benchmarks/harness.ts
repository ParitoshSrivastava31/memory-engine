import { MemoryEngine } from '../src/core/engine';
import { generateSyntheticDataset } from './synthetic-dataset';

async function runBenchmark() {
  console.log('===============================================================');
  console.log('⚡ MemoryEngine Benchmark Suite');
  console.log('===============================================================');

  const engine = new MemoryEngine({
    storage: { type: 'memory' },
    embedding: { provider: 'mock', dimensions: 512 }
  });

  const dataset = generateSyntheticDataset(200);
  console.log(`Dataset size: ${dataset.length} memory documents`);

  // 1. Ingestion Benchmark
  console.log('\n[1/4] Benchmarking Ingestion Throughput...');
  const t0 = Date.now();
  await engine.ingestBatch(dataset);
  const ingestDurationMs = Date.now() - t0;
  const docsPerSec = (dataset.length / (ingestDurationMs / 1000)).toFixed(1);
  console.log(`✓ Ingested ${dataset.length} documents in ${ingestDurationMs}ms (${docsPerSec} docs/sec)`);

  // 2. Search Latency Benchmark (Dense vs Sparse vs Hybrid)
  console.log('\n[2/4] Benchmarking Search Latency (100 queries each)...');
  const queries = [
    'salary negotiation house buying analogy',
    'distributed consensus Raft algorithm',
    'forgetting curve Hermann Ebbinghaus spaced recall',
    'evolutionary fear of night and darkness',
    'vector embeddings high dimensional geometric space',
    'first principles thinking fundamental truths',
    'CAP theorem network partitions distributed systems',
    'cognitive load theory working memory'
  ];

  async function benchmarkMode(mode: 'dense' | 'sparse' | 'hybrid') {
    const latencies: number[] = [];
    for (let i = 0; i < 100; i++) {
      const q = queries[i % queries.length];
      const start = performance.now();
      await engine.search({ query: q, mode, limit: 10 });
      latencies.push(performance.now() - start);
    }

    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)].toFixed(2);
    const p95 = latencies[Math.floor(latencies.length * 0.95)].toFixed(2);
    const p99 = latencies[Math.floor(latencies.length * 0.99)].toFixed(2);

    console.log(`  - ${mode.toUpperCase().padEnd(6)} -> p50: ${p50}ms | p95: ${p95}ms | p99: ${p99}ms`);
  }

  await benchmarkMode('dense');
  await benchmarkMode('sparse');
  await benchmarkMode('hybrid');

  // 3. Retrieval Recall Accuracy Test
  console.log('\n[3/4] Testing Concept Retrieval Accuracy...');
  const testQuery = 'there was a video where the guy compared salary negotiation to buying real estate';
  const hybridHit = await engine.search({ query: testQuery, mode: 'hybrid', limit: 5 });

  console.log(`Query: "${testQuery}"`);
  console.log(`Top Result: [${hybridHit.hits[0]?.item.id}] ${hybridHit.hits[0]?.item.title}`);
  console.log(`Match Score: ${hybridHit.hits[0]?.score}`);

  if (hybridHit.hits[0]?.item.id === 'mem_1') {
    console.log('✓ Accuracy: 100% (Correct conceptual match retrieved at Rank 1)');
  } else {
    console.log('⚠ Accuracy warning: Top hit did not match target item.');
  }

  // 4. Resurfacing Benchmark
  console.log('\n[4/4] Benchmarking Resurfacing & Decay Calculation...');
  const tResurfaceStart = performance.now();
  const resurfaced = await engine.resurface({
    limit: 5,
    decayThreshold: 0.45,
    halfLifeDays: 30
  });
  const resurfaceMs = (performance.now() - tResurfaceStart).toFixed(2);

  console.log(`✓ Resurfaced ${resurfaced.length} forgotten memories in ${resurfaceMs}ms`);
  resurfaced.forEach((r, idx) => {
    console.log(`  ${idx + 1}. [${r.item.id}] "${r.item.title || r.item.text.slice(0, 35)}" -> Retention: ${Math.round(r.retention * 100)}% (${Math.round(r.daysSinceLastRecall)}d ago) | Score: ${r.resurfaceScore}`);
  });

  console.log('\n===============================================================');
  console.log('🎉 Benchmark Suite Completed Successfully');
  console.log('===============================================================');
}

runBenchmark().catch(console.error);
