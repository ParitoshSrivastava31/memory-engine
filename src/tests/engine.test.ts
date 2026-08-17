import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryEngine } from '../core/engine';
import { TextNormalizer } from '../ingestion/normalizer';
import { SemanticChunker } from '../ingestion/chunker';
import { MemoryDecayCalculator } from '../resurfacing/decay';
import { MetadataFilter } from '../retrieval/filter';
import { VectorSimilarity } from '../retrieval/dense';

test('TextNormalizer cleans transcripts and extracts tags/URLs', () => {
  const raw = `
    [00:14] Hey everyone! Today we discuss salary negotiation #career #money.
    (01:23) Never treat it like a fight.
    Check https://example.com/guide for details.
  `;
  const result = TextNormalizer.normalize(raw);
  assert.ok(!result.cleanText.includes('[00:14]'));
  assert.ok(!result.cleanText.includes('(01:23)'));
  assert.ok(result.extractedTags.includes('career'));
  assert.ok(result.extractedTags.includes('money'));
  assert.ok(result.extractedUrls.includes('https://example.com/guide'));
  assert.ok(result.wordCount > 10);
});

test('SemanticChunker handles long texts with overlap', () => {
  const chunker = new SemanticChunker({ maxChunkSizeChars: 100, chunkOverlapChars: 20 });
  const text = 'First paragraph with some text. Second paragraph with more text. Third paragraph detailing additional concepts.';
  const chunks = chunker.chunk(text);
  assert.ok(chunks.length >= 2);
  assert.strictEqual(chunks[0].index, 0);
  assert.ok(chunks[0].tokenEstimate > 0);
});

test('MetadataFilter evaluates operators correctly', () => {
  const meta = { author: 'paritosh', category: 'engineering', rating: 5, tags: ['ai', 'memory'] };

  assert.strictEqual(MetadataFilter.matches(meta, { author: 'paritosh' }), true);
  assert.strictEqual(MetadataFilter.matches(meta, { author: 'other' }), false);
  assert.strictEqual(MetadataFilter.matches(meta, { rating: { $gte: 4 } }), true);
  assert.strictEqual(MetadataFilter.matches(meta, { rating: { $lt: 5 } }), false);
  assert.strictEqual(MetadataFilter.matches(meta, { tags: { $contains: 'memory' } }), true);
  assert.strictEqual(MetadataFilter.matches(meta, { category: { $in: ['engineering', 'design'] } }), true);
});

test('VectorSimilarity calculates valid cosine similarity', () => {
  const a = [1, 0, 0];
  const b = [1, 0, 0];
  const c = [0, 1, 0];

  assert.strictEqual(VectorSimilarity.cosine(a, b), 1.0);
  assert.strictEqual(VectorSimilarity.cosine(a, c), 0.0);
});

test('MemoryDecayCalculator models Ebbinghaus forgetting curve', () => {
  const now = new Date();
  const day30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const day60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

  const freshItem: any = { lastRecalledAt: now, recallCount: 0 };
  const oldItem: any = { lastRecalledAt: day30, recallCount: 0 };
  const ancientItem: any = { lastRecalledAt: day60, recallCount: 0 };
  const reinforcedItem: any = { lastRecalledAt: day30, recallCount: 3 };

  const fresh = MemoryDecayCalculator.calculateRetention(freshItem, { baseHalfLifeDays: 30, asOfDate: now });
  const old = MemoryDecayCalculator.calculateRetention(oldItem, { baseHalfLifeDays: 30, asOfDate: now });
  const ancient = MemoryDecayCalculator.calculateRetention(ancientItem, { baseHalfLifeDays: 30, asOfDate: now });
  const reinforced = MemoryDecayCalculator.calculateRetention(reinforcedItem, { baseHalfLifeDays: 30, asOfDate: now });

  assert.strictEqual(fresh.retention, 1.0);
  assert.ok(Math.abs(old.retention - 0.5) < 0.01, '30-day item should be ~50% retention');
  assert.ok(ancient.retention < old.retention, '60-day item should be lower retention than 30-day');
  assert.ok(reinforced.retention > old.retention, 'Reinforced item should retain better than unreinforced');
});

test('MemoryEngine end-to-end ingest, hybrid search, and resurface', async () => {
  const engine = new MemoryEngine({
    storage: { type: 'memory' },
    embedding: { provider: 'mock', dimensions: 128 }
  });

  // 1. Ingest items
  const res1 = await engine.ingest({
    id: 'reel_negotiation',
    title: 'Salary Negotiation & Real Estate Analogy',
    text: 'When negotiating your salary, never make it adversarial. Think of it like buying a house where both buyer and seller need peace of mind.',
    metadata: { domain: 'career', source: 'instagram' },
    createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000), // 45 days ago
    importance: 0.9
  });

  const res2 = await engine.ingest({
    id: 'doc_distributed_systems',
    title: 'Raft Consensus Protocol',
    text: 'Raft is a consensus algorithm designed as an alternative to Paxos. It uses leader election and log replication.',
    metadata: { domain: 'engineering', source: 'notes' },
    createdAt: new Date() // today
  });

  assert.strictEqual(res1.chunkCount, 1);
  assert.strictEqual(res2.chunkCount, 1);

  // 2. Hybrid Search for conceptual match
  const searchResults = await engine.search({
    query: 'salary negotiation house buying analogy',
    mode: 'hybrid'
  });

  assert.ok(searchResults.hits.length > 0);
  assert.strictEqual(searchResults.hits[0].item.id, 'reel_negotiation');
  assert.ok(searchResults.hits[0].score > 0);

  // 3. Search with filter
  const filteredResults = await engine.search({
    query: 'consensus',
    filter: { domain: 'engineering' }
  });
  assert.strictEqual(filteredResults.hits.length, 1);
  assert.strictEqual(filteredResults.hits[0].item.id, 'doc_distributed_systems');

  // 4. Resurface forgotten memories
  const resurfaced = await engine.resurface({
    decayThreshold: 0.5,
    halfLifeDays: 30
  });

  assert.ok(resurfaced.length >= 1);
  assert.strictEqual(resurfaced[0].item.id, 'reel_negotiation');
  assert.ok(resurfaced[0].retention < 0.5);
  assert.ok(resurfaced[0].resurfaceReason.length > 0);

  // 5. Test Recall Record
  await engine.recordRecall('reel_negotiation');
  const updatedItem = await engine.getItem('reel_negotiation');
  assert.strictEqual(updatedItem?.recallCount, 1);

  await engine.close();
});
