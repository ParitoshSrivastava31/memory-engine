import { MemoryItem, MemoryChunk, StorageAdapter } from '../core/types';
import { StorageError } from '../core/errors';

export interface PgVectorConfig {
  connectionString?: string;
  poolConfig?: any;
  tableNameItems?: string;
  tableNameChunks?: string;
}

export class PgVectorStorage implements StorageAdapter {
  private pool: any;
  private initialized = false;
  private itemsTable: string;
  private chunksTable: string;

  constructor(config?: PgVectorConfig) {
    this.itemsTable = config?.tableNameItems || 'memory_items';
    this.chunksTable = config?.tableNameChunks || 'memory_chunks';

    try {
      // Dynamic import of pg to keep library zero-dependency if pg is optional
      const { Pool } = require('pg');
      this.pool = new Pool(
        config?.poolConfig || {
          connectionString: config?.connectionString || process.env.DATABASE_URL
        }
      );
    } catch (e: any) {
      throw new StorageError(
        'pg package is required for PgVectorStorage. Run: npm install pg @types/pg',
        'constructor',
        e
      );
    }
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      const client = await this.pool.connect();
      try {
        await client.query('CREATE EXTENSION IF NOT EXISTS vector;');
        await client.query(`
          CREATE TABLE IF NOT EXISTS ${this.itemsTable} (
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
        `);
        await client.query(`
          CREATE TABLE IF NOT EXISTS ${this.chunksTable} (
            id TEXT PRIMARY KEY,
            item_id TEXT NOT NULL REFERENCES ${this.itemsTable}(id) ON DELETE CASCADE,
            chunk_index INTEGER NOT NULL,
            text TEXT NOT NULL,
            embedding vector(1536),
            metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
            token_estimate INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        this.initialized = true;
      } finally {
        client.release();
      }
    } catch (e: any) {
      throw new StorageError(`Failed to initialize PostgreSQL schema: ${e.message}`, 'initialize', e);
    }
  }

  async insertItem(item: MemoryItem): Promise<void> {
    await this.initialize();
    const query = `
      INSERT INTO ${this.itemsTable} 
        (id, title, text, metadata, created_at, updated_at, last_recalled_at, recall_count, importance, chunk_count, hash)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        text = EXCLUDED.text,
        metadata = EXCLUDED.metadata,
        updated_at = EXCLUDED.updated_at,
        importance = EXCLUDED.importance,
        chunk_count = EXCLUDED.chunk_count,
        hash = EXCLUDED.hash;
    `;

    await this.pool.query(query, [
      item.id,
      item.title || null,
      item.text,
      JSON.stringify(item.metadata),
      item.createdAt,
      item.updatedAt,
      item.lastRecalledAt,
      item.recallCount,
      item.importance,
      item.chunkCount,
      item.hash
    ]);
  }

  async insertChunks(chunks: MemoryChunk[]): Promise<void> {
    if (chunks.length === 0) return;
    await this.initialize();

    for (const chunk of chunks) {
      const vectorStr = chunk.embedding ? `[${chunk.embedding.join(',')}]` : null;
      const query = `
        INSERT INTO ${this.chunksTable}
          (id, item_id, chunk_index, text, embedding, metadata, token_estimate, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (id) DO UPDATE SET
          text = EXCLUDED.text,
          embedding = EXCLUDED.embedding,
          metadata = EXCLUDED.metadata,
          token_estimate = EXCLUDED.token_estimate;
      `;

      await this.pool.query(query, [
        chunk.id,
        chunk.itemId,
        chunk.index,
        chunk.text,
        vectorStr,
        JSON.stringify(chunk.metadata),
        chunk.tokenEstimate,
        chunk.createdAt
      ]);
    }
  }

  async getItem(id: string): Promise<MemoryItem | null> {
    await this.initialize();
    const res = await this.pool.query(`SELECT * FROM ${this.itemsTable} WHERE id = $1`, [id]);
    if (res.rows.length === 0) return null;
    return this.mapRowToItem(res.rows[0]);
  }

  async getItems(ids: string[]): Promise<MemoryItem[]> {
    if (ids.length === 0) return [];
    await this.initialize();
    const res = await this.pool.query(`SELECT * FROM ${this.itemsTable} WHERE id = ANY($1)`, [ids]);
    return res.rows.map((r: any) => this.mapRowToItem(r));
  }

  async deleteItem(id: string): Promise<boolean> {
    await this.initialize();
    const res = await this.pool.query(`DELETE FROM ${this.itemsTable} WHERE id = $1`, [id]);
    return (res.rowCount || 0) > 0;
  }

  async searchDense(
    embedding: number[],
    options: { limit: number; filter?: Record<string, any>; minSimilarity?: number }
  ): Promise<Array<{ chunk: MemoryChunk; score: number }>> {
    await this.initialize();
    const vectorStr = `[${embedding.join(',')}]`;
    const minSim = options.minSimilarity ?? 0.0;

    let filterClause = '';
    const params: any[] = [vectorStr, options.limit];

    if (options.filter && Object.keys(options.filter).length > 0) {
      params.push(JSON.stringify(options.filter));
      filterClause = `AND metadata @> $${params.length}::jsonb`;
    }

    const query = `
      SELECT *,
        (1 - (embedding <=> $1::vector))::FLOAT AS similarity
      FROM ${this.chunksTable}
      WHERE embedding IS NOT NULL ${filterClause}
        AND (1 - (embedding <=> $1::vector)) >= ${minSim}
      ORDER BY embedding <=> $1::vector
      LIMIT $2;
    `;

    const res = await this.pool.query(query, params);
    return res.rows.map((r: any) => ({
      chunk: this.mapRowToChunk(r),
      score: Number(r.similarity)
    }));
  }

  async searchSparse(
    query: string,
    options: { limit: number; filter?: Record<string, any> }
  ): Promise<Array<{ chunk: MemoryChunk; score: number }>> {
    await this.initialize();
    let filterClause = '';
    const params: any[] = [query, options.limit];

    if (options.filter && Object.keys(options.filter).length > 0) {
      params.push(JSON.stringify(options.filter));
      filterClause = `AND metadata @> $${params.length}::jsonb`;
    }

    const sql = `
      SELECT *,
        ts_rank_cd(to_tsvector('english', text), plainto_tsquery('english', $1))::FLOAT AS rank_score
      FROM ${this.chunksTable}
      WHERE to_tsvector('english', text) @@ plainto_tsquery('english', $1) ${filterClause}
      ORDER BY rank_score DESC
      LIMIT $2;
    `;

    const res = await this.pool.query(sql, params);
    return res.rows.map((r: any) => ({
      chunk: this.mapRowToChunk(r),
      score: Number(r.rank_score)
    }));
  }

  async listAllItems(filter?: Record<string, any>): Promise<MemoryItem[]> {
    await this.initialize();
    let filterClause = '';
    const params: any[] = [];

    if (filter && Object.keys(filter).length > 0) {
      params.push(JSON.stringify(filter));
      filterClause = `WHERE metadata @> $1::jsonb`;
    }

    const res = await this.pool.query(`SELECT * FROM ${this.itemsTable} ${filterClause} ORDER BY created_at DESC`, params);
    return res.rows.map((r: any) => this.mapRowToItem(r));
  }

  async listAllChunks(): Promise<MemoryChunk[]> {
    await this.initialize();
    const res = await this.pool.query(`SELECT * FROM ${this.chunksTable} ORDER BY created_at DESC`);
    return res.rows.map((r: any) => this.mapRowToChunk(r));
  }

  async updateRecallHistory(itemId: string, recallTime: Date): Promise<void> {
    await this.initialize();
    await this.pool.query(
      `UPDATE ${this.itemsTable} SET last_recalled_at = $1, recall_count = recall_count + 1, updated_at = NOW() WHERE id = $2`,
      [recallTime, itemId]
    );
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
    }
  }

  private mapRowToItem(row: any): MemoryItem {
    return {
      id: row.id,
      title: row.title || undefined,
      text: row.text,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : (row.metadata || {}),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      lastRecalledAt: new Date(row.last_recalled_at),
      recallCount: Number(row.recall_count),
      importance: Number(row.importance),
      chunkCount: Number(row.chunk_count),
      hash: row.hash
    };
  }

  private mapRowToChunk(row: any): MemoryChunk {
    let embedding: number[] | undefined;
    if (row.embedding) {
      if (Array.isArray(row.embedding)) {
        embedding = row.embedding;
      } else if (typeof row.embedding === 'string') {
        embedding = row.embedding.replace(/[\[\]]/g, '').split(',').map(Number);
      }
    }

    return {
      id: row.id,
      itemId: row.item_id,
      index: Number(row.chunk_index),
      text: row.text,
      embedding,
      metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : (row.metadata || {}),
      tokenEstimate: Number(row.token_estimate),
      createdAt: new Date(row.created_at)
    };
  }
}
