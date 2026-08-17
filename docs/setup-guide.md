# 🚀 MemoryEngine — Step-by-Step Integration & Setup Guide

This guide walks you step-by-step through installing, configuring, and integrating **MemoryEngine** into any AI application, SaaS backend, or agentic workflow.

---

## 📋 Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [Installation](#2-installation)
3. [Choosing Your Architecture](#3-choosing-your-architecture)
4. [Database Setup (PostgreSQL + pgvector)](#4-database-setup-postgresql--pgvector)
5. [Environment Variables](#5-environment-variables)
6. [Initializing the Engine](#6-initializing-the-engine)
7. [Step-by-Step Core Workflows](#7-step-by-step-core-workflows)
   - [7.1 Ingesting Content (Transcripts, Notes, Articles)](#71-ingesting-content)
   - [7.2 Ingesting in Batches](#72-ingesting-in-batches)
   - [7.3 Semantic & Hybrid Retrieval](#73-semantic--hybrid-retrieval)
   - [7.4 LLM Context Packing (RAG Pipeline)](#74-llm-context-packing-rag-pipeline)
   - [7.5 Ebbinghaus Forgetting Curve Resurfacing](#75-ebbinghaus-forgetting-curve-resurfacing)
   - [7.6 Reinforcing Recall (Spaced Repetition)](#76-reinforcing-recall)
   - [7.7 Generating the Associative Memory Graph](#77-generating-the-associative-memory-graph)
8. [Production Deployment Checklist](#8-production-deployment-checklist)
9. [Troubleshooting & FAQs](#9-troubleshooting--faqs)

---

## 1. Prerequisites

Before starting, ensure you have:
* **Node.js**: `v18.0.0` or higher (tested on Node 18, 20, 22).
* **TypeScript** (optional but recommended): `v5.0+` or modern JavaScript (ESM / CommonJS).
* **PostgreSQL** (for persistent production mode): PostgreSQL 15+ with the `pgvector` extension enabled (supported natively by [Supabase](https://supabase.com), [Neon](https://neon.tech), [AWS RDS](https://aws.amazon.com/rds/), or Docker).
* **AI Embeddings API Key** (for production semantic vector search): [OpenAI](https://platform.openai.com) or [Google Gemini](https://ai.google.dev).

---

## 2. Installation

Install the package into your project:

```bash
npm install @paritosh31/memory-engine
# or
yarn add @paritosh31/memory-engine
# or
pnpm add @paritosh31/memory-engine
```

### Optional PostgreSQL Driver
If you plan to use PostgreSQL with `pgvector` for persistent storage, install the PostgreSQL driver:

```bash
npm install pg
npm install --save-dev @types/pg
```

*(If you are running the zero-dependency In-Memory mode for local development, testing, or edge runtimes, no extra packages are needed.)*

---

## 3. Choosing Your Architecture

MemoryEngine supports two operational modes:

| Mode | Storage Adapter | Embedding Provider | Best For | External Requirements |
|---|---|---|---|---|
| **Development / Local** | `InMemoryStorage` | `MockEmbedder` | Rapid local prototyping, unit tests, CI/CD | None (zero setup) |
| **Production** | `PgVectorStorage` | `OpenAIEmbedder` or `GeminiEmbedder` | Production SaaS, apps with persistent user memory | PostgreSQL + pgvector, API Key |

---

## 4. Database Setup (PostgreSQL + pgvector)

If you are using PostgreSQL in production:

### Option A: Local Docker (Fastest for testing)
Run a pre-configured PostgreSQL instance with pgvector:
```bash
docker run -d \
  --name memory-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=memory_engine \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

### Option B: Cloud PostgreSQL (Supabase / Neon)
1. In your database dashboard (e.g. Supabase SQL Editor), enable the vector extension:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
   ```
2. **Schema Migration**: MemoryEngine will automatically create its required tables and indexes on first boot. Alternatively, you can run the production DDL schema directly from [`src/storage/schema.sql`](memory-engine/src/storage/schema.sql).

---

## 5. Environment Variables

Create or update your `.env` file with your credentials:

```env
# Database Connection (required for PgVectorStorage)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/memory_engine

# Embedding Provider API Keys (choose one or both)
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
GEMINI_API_KEY=AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

---

## 6. Initializing the Engine

### In-Memory Quickstart (Development Mode)
```typescript
import { MemoryEngine } from 'memory-engine';

// Uses in-memory storage and fast local mock embeddings
const memory = new MemoryEngine();
```

### Production Setup (PostgreSQL + OpenAI Embeddings)
```typescript
import { 
  MemoryEngine, 
  PgVectorStorage, 
  OpenAIEmbedder 
} from 'memory-engine';

export const memory = new MemoryEngine({
  // 1. Storage Backend
  storage: new PgVectorStorage({
    connectionString: process.env.DATABASE_URL
  }),

  // 2. Embedding Provider
  embedding: new OpenAIEmbedder({
    apiKey: process.env.OPENAI_API_KEY,
    model: 'text-embedding-3-small' // 1536 dimensions
  }),

  // 3. Chunking Preferences
  chunking: {
    maxChunkSizeChars: 1000,
    chunkOverlapChars: 120
  },

  // 4. Default Search & Resurfacing Defaults
  defaultTopK: 10,
  resurfaceHalfLifeDays: 30
});
```

### Production Setup with Google Gemini Embeddings
```typescript
import { MemoryEngine, PgVectorStorage, GeminiEmbedder } from 'memory-engine';

export const memory = new MemoryEngine({
  storage: new PgVectorStorage({
    connectionString: process.env.DATABASE_URL
  }),
  embedding: new GeminiEmbedder({
    apiKey: process.env.GEMINI_API_KEY,
    model: 'text-embedding-004' // 768 dimensions
  })
});
```

---

## 7. Step-by-Step Core Workflows

### 7.1 Ingesting Content
Feed raw transcripts, voice notes, articles, or OCR text into the engine. The engine automatically handles text cleaning, timestamp stripping, recursive chunking, metadata extraction, and vector embedding.

```typescript
// Ingest an individual piece of knowledge
const result = await memory.ingest({
  id: 'podcast_episode_104', // optional: unique string ID
  title: 'Salary Negotiation & Real Estate Mental Models',
  text: `
    [00:14] Host: Welcome back. Today we have an incredible episode on career strategy.
    [00:28] Guest: When you are negotiating a compensation package, never make it adversarial.
    Think of it exactly like buying a house. Both the buyer and seller want the deal to go through,
    and both need peace of mind. Frame your asks as win-win terms.
  `,
  metadata: {
    source: 'podcast',
    author: 'Chris Voss',
    tags: ['negotiation', 'career', 'psychology'],
    episodeNumber: 104
  },
  createdAt: new Date('2026-06-15'), // original date if backfilling
  importance: 0.9 // 0.0 to 1.0 inherent priority
});

console.log(`Ingested into ${result.chunkCount} chunks (${result.tokensProcessed} tokens).`);
```

---

### 7.2 Ingesting in Batches
When importing an existing database or backfilling large datasets:

```typescript
const documents = [
  { id: 'note_1', title: 'Raft Consensus', text: 'Raft is a leader-election consensus protocol...' },
  { id: 'note_2', title: 'CRDTs Overview', text: 'Conflict-free replicated data types allow concurrent edits...' }
];

const results = await memory.ingestBatch(documents);
console.log(`Successfully ingested ${results.length} documents.`);
```

---

### 7.3 Semantic & Hybrid Retrieval
Query your knowledge base using conceptual descriptions rather than exact keywords.

```typescript
// 1. Hybrid Search (Dense Vectors + Sparse BM25 via Reciprocal Rank Fusion)
const results = await memory.search({
  query: 'analogy comparing salary negotiation to buying real estate',
  mode: 'hybrid', // 'hybrid' | 'dense' | 'sparse'
  limit: 5,
  minSimilarity: 0.35, // threshold for vector match
  filter: {
    source: 'podcast',
    tags: { $contains: 'career' } // structured metadata filter
  }
});

for (const hit of results.hits) {
  console.log(`Hit: [${hit.item.id}] ${hit.item.title} (Score: ${hit.score})`);
  console.log(`Snippet: "${hit.bestChunk.text}"\n`);
}
```

#### Metadata Filter Operators Supported:
* `$eq`, `$neq` (exact equality / inequality)
* `$in`, `$nin` (membership checks)
* `$gt`, `$gte`, `$lt`, `$lte` (numeric and date comparisons)
* `$contains` (string substring or array element containment)
* `$all` (array superset match)

---

### 7.4 LLM Context Packing (RAG Pipeline)
Use MemoryEngine to retrieve the most relevant context and supply it to an LLM (e.g. OpenAI GPT-4, Anthropic Claude, or Google Gemini) to answer user questions with precision.

```typescript
import { memory } from './memory-instance';
import OpenAI from 'openai';

const openai = new OpenAI();

async function askAssistant(userQuestion: string) {
  // 1. Retrieve the top relevant memories
  const searchResults = await memory.search({
    query: userQuestion,
    limit: 3,
    mode: 'hybrid'
  });

  // 2. Pack the retrieved chunks into a clean context window
  const context = searchResults.hits
    .map((hit, idx) => `[Source ${idx + 1}: ${hit.item.title || hit.item.id}]\n${hit.bestChunk.text}`)
    .join('\n\n---\n\n');

  // 3. Prompt the LLM with the context
  const response = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: `You are an AI with access to the user's long-term memory. Answer the question using ONLY the provided memories below:\n\n${context}`
      },
      {
        role: 'user',
        content: userQuestion
      }
    ]
  });

  return response.choices[0].message.content;
}

// Usage:
const answer = await askAssistant("How should I frame compensation discussions?");
console.log(answer);
```

---

### 7.5 Ebbinghaus Forgetting Curve Resurfacing
Set up a daily digest or notification service to redisplay valuable ideas before they are forgotten.

```typescript
// Query for memories that have decayed in human retention
const forgottenMemories = await memory.resurface({
  limit: 3,
  decayThreshold: 0.40, // retention dropped below 40%
  halfLifeDays: 30,     // base stability half-life
  boostBridges: true    // boost ideas that connect multiple topic clusters
});

for (const memory of forgottenMemories) {
  console.log(`Resurface: "${memory.item.title}"`);
  console.log(`Retention: ${Math.round(memory.retention * 100)}%`);
  console.log(`Reason: ${memory.resurfaceReason}`);
  
  if (memory.relatedMemories?.length) {
    console.log(`Connected with: ${memory.relatedMemories.map(m => m.title).join(', ')}`);
  }
}
```

---

### 7.6 Reinforcing Recall
When a user reviews, reads, or searches a memory, call `recordRecall` to reset its forgetting curve and increase its future memory stability:

```typescript
// Resets the Ebbinghaus decay timer and increments recall_count
await memory.recordRecall('podcast_episode_104');
```

---

### 7.7 Generating the Associative Memory Graph
Explore the conceptual connections discovered across all saved memories:

```typescript
const graph = await memory.getGraph({ minSimilarity: 0.60 });

console.log(`Graph Nodes (Memories): ${graph.nodes.length}`);
console.log(`Graph Edges (Associations): ${graph.edges.length}`);

for (const edge of graph.edges) {
  console.log(`Connected: [${edge.sourceId}] <---(${edge.similarity})---> [${edge.targetId}]`);
}
```

---

## 8. Production Deployment Checklist

1. **Enable PostgreSQL Vector Index**:
   Ensure your PostgreSQL instance has an HNSW index on `memory_chunks(embedding)` for sub-5ms vector queries:
   ```sql
   CREATE INDEX IF NOT EXISTS idx_memory_chunks_embedding_hnsw
       ON memory_chunks
       USING hnsw (embedding vector_cosine_ops)
       WITH (m = 16, ef_construction = 64);
   ```
2. **Connection Pooling**:
   In serverless environments (Next.js API routes, AWS Lambda, Vercel), configure connection pooling or use a pooled connection string (e.g. Supabase port 6543 or Neon pooled URL).
3. **Graceful Shutdown**:
   When your application terminates, close the database connection pool:
   ```typescript
   process.on('SIGTERM', async () => {
     await memory.close();
     process.exit(0);
   });
   ```

---

## 9. Troubleshooting & FAQs

### Q: Do I need to run database migrations manually?
**A**: No. When using `PgVectorStorage`, `MemoryEngine` checks and automatically creates the required tables (`memory_items`, `memory_chunks`) on the first query if they do not exist.

### Q: What happens if an API key is missing?
**A**: By default, `MemoryEngine` defaults to `InMemoryStorage` and `MockEmbedder`, allowing your application to start and pass automated tests with zero environment setup. For production, specify `OPENAI_API_KEY` or `GEMINI_API_KEY`.

### Q: How does hybrid search prevent vector hallucinations?
**A**: Reciprocal Rank Fusion (RRF) combines vector semantic proximity (which excels at fuzzy conceptual matching) with sparse BM25 (which excels at exact alphanumeric names, IDs, and keywords). Even if a vector embedding has a false-positive similarity, the lexical rank grounds the combined score.

---

## 📚 Related Resources
* [Architecture Deep Dive](memory-engine/docs/architecture.md)
* [Performance Benchmarks](memory-engine/docs/benchmarks.md)
* [Example Scripts](memory-engine/examples)
