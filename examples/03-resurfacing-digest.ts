import { MemoryEngine } from '../src/core/engine';

async function main() {
  console.log('--- Example 03: Forgotten Ideas Digest (Ebbinghaus Decay) ---');

  const engine = new MemoryEngine();

  // Ingest memories from different points in time
  await engine.ingest({
    id: 'idea_ancient',
    title: 'Why Religion Formed as the First Constitution',
    text: 'Early humans feared the unknown and darkness. Leaders placed God where human enforcement could not reach to preserve community survival.',
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // 90 days ago
    importance: 0.95
  });

  await engine.ingest({
    id: 'idea_fresh',
    title: 'Latest React 19 Compiler Updates',
    text: 'React 19 automates memoization of hooks and components with the new React compiler.',
    createdAt: new Date() // today
  });

  // Calculate memories decaying below 40% retention
  const forgotten = await engine.resurface({
    decayThreshold: 0.40,
    halfLifeDays: 30
  });

  console.log(`\nFound ${forgotten.length} memory eligible for resurfacing:`);
  for (const f of forgotten) {
    console.log(`\n• [${f.item.title}]`);
    console.log(`  - Current Retention: ${Math.round(f.retention * 100)}%`);
    console.log(`  - Days Forgotten: ${Math.round(f.daysSinceLastRecall)} days`);
    console.log(`  - Resurface Reason: ${f.resurfaceReason}`);
  }
}

main().catch(console.error);
