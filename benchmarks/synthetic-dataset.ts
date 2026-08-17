import { IngestInput } from '../src/core/types';

export const SYNTHETIC_MEMORIES: IngestInput[] = [
  {
    id: 'mem_1',
    title: 'Salary Negotiation & Real Estate Analogy',
    text: 'When negotiating your salary, never treat it like a battle. Treat it like buying a house where both parties need to feel safe closing.',
    metadata: { category: 'career', tags: ['negotiation', 'psychology'] },
    importance: 0.9,
    createdAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_2',
    title: 'Raft Consensus in Distributed Systems',
    text: 'Raft decomposes consensus into leader election, log replication, and safety. A node can be leader, follower, or candidate.',
    metadata: { category: 'engineering', tags: ['distributed-systems', 'algorithms'] },
    importance: 0.8,
    createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_3',
    title: 'The Forgetting Curve & Spaced Repetition',
    text: 'Hermann Ebbinghaus discovered that memory retention decays exponentially over time unless reinforced through active recall intervals.',
    metadata: { category: 'neuroscience', tags: ['memory', 'learning'] },
    importance: 0.95,
    createdAt: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_4',
    title: 'First Principles Thinking vs Analogy',
    text: 'First principles thinking is the act of boiling a problem down to the most fundamental truths and reasoning up from there.',
    metadata: { category: 'philosophy', tags: ['mental-models', 'reasoning'] },
    importance: 0.85,
    createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_5',
    title: 'Database Indexing: B-Trees vs LSM Trees',
    text: 'B-Trees optimize for read-heavy workloads with in-place updates. LSM Trees optimize for write-heavy throughput by appending to memtable and SSTables.',
    metadata: { category: 'databases', tags: ['storage', 'performance'] },
    importance: 0.75,
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_6',
    title: 'Evolutionary Origins of Fear and Darkness',
    text: 'Prehistoric humans feared the night because nocturnal predators hunted in darkness. Early community rituals formed around the campfire for survival.',
    metadata: { category: 'anthropology', tags: ['evolution', 'human-behavior'] },
    importance: 0.9,
    createdAt: new Date(Date.now() - 75 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_7',
    title: 'Reciprocal Rank Fusion in Hybrid Search',
    text: 'RRF combines ranked lists from dense vector search and sparse BM25 lexical search by summing reciprocal ranks with constant k=60.',
    metadata: { category: 'search', tags: ['ir', 'hybrid-search', 'vector'] },
    importance: 0.85,
    createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000)
  },
  {
    id: 'mem_8',
    title: 'Product Design Taste vs Speed',
    text: 'Steve Jobs prioritized uncompromising craft and taste over rushed shipping. Great software feels inevitable because every detail was deliberated.',
    metadata: { category: 'design', tags: ['craft', 'product', 'steve-jobs'] },
    importance: 0.9,
    createdAt: new Date(Date.now() - 110 * 24 * 60 * 60 * 1000)
  }
];

// Generate 100 realistic synthetic items for stress-testing
export function generateSyntheticDataset(count: number = 100): IngestInput[] {
  const items: IngestInput[] = [...SYNTHETIC_MEMORIES];
  const domains = ['engineering', 'philosophy', 'finance', 'neuroscience', 'design', 'biology', 'history'];
  const concepts = [
    ['Zero knowledge proofs provide privacy by verifying statements without revealing underlying data.', 'cryptography'],
    ['Cognitive load theory suggests working memory has limited capacity and schemas reduce strain.', 'psychology'],
    ['Compounding interest is the eighth wonder of the world according to economic folklore.', 'finance'],
    ['Vector embeddings project unstructured semantic meaning into high-dimensional geometric space.', 'ai'],
    ['Biological evolution favors organisms that balance exploration with exploitation of resources.', 'evolution'],
    ['Distributed consensus under network partitions is constrained by the CAP theorem.', 'distributed-systems'],
    ['Microservices introduce network latency and distributed tracing overhead compared to monoliths.', 'architecture']
  ];

  for (let i = items.length; i < count; i++) {
    const concept = concepts[i % concepts.length];
    const domain = domains[i % domains.length];
    const daysAgo = (i * 3) % 180;

    items.push({
      id: `synth_mem_${i + 1}`,
      title: `Item ${i + 1}: ${concept[1]} insight`,
      text: `${concept[0]} Extended context for item ${i + 1} exploring system implications and practical considerations.`,
      metadata: { category: domain, tags: [concept[1], domain] },
      importance: Number((0.4 + (i % 6) * 0.1).toFixed(2)),
      createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000)
    });
  }

  return items;
}
