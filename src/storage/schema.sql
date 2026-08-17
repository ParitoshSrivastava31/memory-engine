-- =========================================================================
-- MemoryEngine — Production Schema for PostgreSQL with pgvector
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Memory Items (Parent Entity)
CREATE TABLE IF NOT EXISTS memory_items (
    id TEXT PRIMARY KEY,
    title TEXT,
    text TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_recalled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    recall_count INTEGER NOT NULL DEFAULT 0,
    importance REAL NOT NULL DEFAULT 0.5,
    chunk_count INTEGER NOT NULL DEFAULT 1,
    hash TEXT NOT NULL
);

-- 2. Memory Chunks (Vector & Lexical Searchable Units)
CREATE TABLE IF NOT EXISTS memory_chunks (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    text TEXT NOT NULL,
    embedding vector(1536),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    token_estimate INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Memory Recall Logs (Spaced Repetition Tracking)
CREATE TABLE IF NOT EXISTS memory_recall_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id TEXT NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
    recalled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    context TEXT
);

-- 4. Memory Graph Edges (Associative Connections)
CREATE TABLE IF NOT EXISTS memory_graph_edges (
    source_id TEXT NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
    target_id TEXT NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
    similarity REAL NOT NULL,
    edge_type TEXT NOT NULL DEFAULT 'semantic_similarity',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (source_id, target_id)
);

-- ─── Indexes for Fast Hybrid & Filtered Retrieval ───

-- Vector Cosine HNSW Index
CREATE INDEX IF NOT EXISTS idx_memory_chunks_embedding_hnsw
    ON memory_chunks
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- Full-Text Lexical GIN Index (BM25 equivalent)
CREATE INDEX IF NOT EXISTS idx_memory_chunks_fts
    ON memory_chunks
    USING GIN (to_tsvector('english', text));

-- Item foreign key & temporal indexes
CREATE INDEX IF NOT EXISTS idx_memory_chunks_item_id ON memory_chunks(item_id);
CREATE INDEX IF NOT EXISTS idx_memory_items_last_recalled ON memory_items(last_recalled_at ASC);
CREATE INDEX IF NOT EXISTS idx_memory_items_metadata ON memory_items USING GIN (metadata jsonb_path_ops);

-- ─── Stored Procedure: Hybrid Vector + Lexical Search ───
CREATE OR REPLACE FUNCTION search_memory_chunks_hybrid(
    query_embedding vector(1536),
    query_text TEXT,
    match_limit INTEGER DEFAULT 10,
    dense_weight FLOAT DEFAULT 0.7,
    sparse_weight FLOAT DEFAULT 0.3,
    rrf_k INTEGER DEFAULT 60
)
RETURNS TABLE (
    chunk_id TEXT,
    item_id TEXT,
    chunk_index INTEGER,
    chunk_text TEXT,
    metadata JSONB,
    token_estimate INTEGER,
    created_at TIMESTAMPTZ,
    dense_score FLOAT,
    sparse_score FLOAT,
    combined_score FLOAT
) AS $$
WITH dense_matches AS (
    SELECT
        c.id,
        (1 - (c.embedding <=> query_embedding))::FLOAT AS d_score,
        ROW_NUMBER() OVER (ORDER BY c.embedding <=> query_embedding) AS d_rank
    FROM memory_chunks c
    WHERE c.embedding IS NOT NULL
    LIMIT match_limit * 3
),
sparse_matches AS (
    SELECT
        c.id,
        ts_rank_cd(to_tsvector('english', c.text), plainto_tsquery('english', query_text))::FLOAT AS s_score,
        ROW_NUMBER() OVER (ORDER BY ts_rank_cd(to_tsvector('english', c.text), plainto_tsquery('english', query_text)) DESC) AS s_rank
    FROM memory_chunks c
    WHERE to_tsvector('english', c.text) @@ plainto_tsquery('english', query_text)
    LIMIT match_limit * 3
)
SELECT
    c.id AS chunk_id,
    c.item_id,
    c.chunk_index,
    c.text AS chunk_text,
    c.metadata,
    c.token_estimate,
    c.created_at,
    COALESCE(dm.d_score, 0)::FLOAT AS dense_score,
    COALESCE(sm.s_score, 0)::FLOAT AS sparse_score,
    (
        COALESCE(dense_weight / (rrf_k + dm.d_rank), 0) +
        COALESCE(sparse_weight / (rrf_k + sm.s_rank), 0)
    )::FLOAT AS combined_score
FROM memory_chunks c
LEFT JOIN dense_matches dm ON dm.id = c.id
LEFT JOIN sparse_matches sm ON sm.id = c.id
WHERE dm.id IS NOT NULL OR sm.id IS NOT NULL
ORDER BY combined_score DESC
LIMIT match_limit;
$$ LANGUAGE sql STABLE;
