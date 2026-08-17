import { MemoryEngine } from '../src/core/engine';

/**
 * Demonstrates how Vault or an Instagram processing worker
 * streams reel transcripts into MemoryEngine and retrieves memories.
 */
async function main() {
  console.log('--- Example 04: Vault / Reel Ingestion Integration ---');

  const engine = new MemoryEngine();

  // Ingest reel transcript from worker
  const reelEvent = {
    reelId: 'reel_98471204',
    author: 'golden_iris',
    videoTranscript: 'Imagine you are one of the earliest human beings. The whole planet is wilderness. You fear the night because nocturnal beasts hunt in darkness.',
    savedAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
  };

  await engine.ingest({
    id: reelEvent.reelId,
    title: `Reel by @${reelEvent.author}`,
    text: reelEvent.videoTranscript,
    metadata: {
      source: 'instagram',
      author: reelEvent.author,
      mediaType: 'video/reel'
    },
    createdAt: reelEvent.savedAt,
    importance: 0.9
  });

  // User later queries memory engine with a fuzzy memory
  const search = await engine.search('video about earliest humans and fear of the night');

  console.log(`User query retrieved Vault item: [${search.hits[0]?.item.id}]`);
  console.log(`Snippet: "${search.hits[0]?.bestChunk.text}"`);
  console.log(`Score: ${search.hits[0]?.score}`);
}

main().catch(console.error);
