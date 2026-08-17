# MemoryEngine Architecture & Technical Specification

## 1. Design Philosophy

Modern information management suffers from what we call the **Archive Paradox**:
> *The easier it is to hoard information, the less likely you are to ever retrieve or use it.*

Traditional databases index documents by exact identifiers, keywords, or folders. Human memory, however, is **associative, contextual, and temporal**. 

MemoryEngine is an infrastructure subsystem engineered around four core primitives:
1. **Ingest**: Normalize noisy raw content (transcripts, OCR, audio text, PDFs) without schema friction.
2. **Understand**: Segment text into coherent semantic windows and generate high-dimensional embeddings.
3. **Retrieve**: Fuse dense vector similarity with sparse BM25 lexical ranking via Reciprocal Rank Fusion (RRF).
4. **Resurface**: Apply Ebbinghaus forgetting curve dynamics and graph bridge analysis to bring decayed ideas back to life.

---

## 2. Ingestion & Semantic Chunking Pipeline

```
Raw Text / Transcript
        │
        ▼
[ TextNormalizer ]  ──► Strips timestamps, robotic artifacts, cleans unicode, extracts tags & URLs
        │
        ▼
[ SemanticChunker ] ──► Recursive splitting on paragraphs -> sentences -> sliding window overlap
        │
        ▼
[ Embedder ]        ──► Generates vector embeddings for each chunk in batch (OpenAI / Gemini / Mock)
        │
        ▼
[ StorageAdapter ]  ──► Inserts parent item & chunk vectors into pgvector / in-memory store
```

### Chunking Mechanics
- **Recursive Boundary Respect**: Chunks never split mid-sentence unless a single sentence exceeds the maximum chunk length.
- **Contextual Sliding Window**: Overlaps trailing words from chunk $n$ into chunk $n+1$ to preserve semantic continuity across vector boundaries.

---

## 3. Hybrid Search & Reciprocal Rank Fusion (RRF)

Dense vector search excels at conceptual matching but struggles with rare identifiers or exact terms. Sparse lexical search (BM25) excels at exact matches but fails at semantic analogies.

MemoryEngine combines both using **Reciprocal Rank Fusion**:

$$\text{Score}_{RRF}(d) = \frac{w_d}{k + r_d(d)} + \frac{w_s}{k + r_s(d)}$$

Where:
- $r_d(d)$: Rank of chunk $d$ in dense cosine similarity results.
- $r_s(d)$: Rank of chunk $d$ in sparse BM25 lexical results.
- $k = 60$: Smoothing constant mitigating outlier rank bias.
- $w_d = 0.7, w_s = 0.3$: Balanced modality weights.

---

## 4. Ebbinghaus Memory Decay & Resurfacing Algorithm

### Mathematical Formulation
Memory retention $R(t)$ decays exponentially as a function of time elapsed $t$ and stability factor $S$:

$$R(t) = \exp\left(-\frac{t \cdot \ln 2}{S}\right)$$

$$S = S_0 \cdot (1 + \alpha \cdot n)$$

Where:
- $t$: Days elapsed since the memory was last reviewed or recalled.
- $S_0$: Base half-life in days (default: 30 days, meaning $R(30) = 0.50$).
- $\alpha$: Stability multiplier per active recall event (default: $0.5$).
- $n$: Total recall count.

### Resurfacing Priority Scoring
When evaluating candidates for resurfacing, MemoryEngine computes a composite priority score:

$$\text{Score}_{resurface}(M) = 0.5 \cdot (1 - R(t)) + 0.3 \cdot \text{Importance}(M) + 0.2 \cdot \text{BridgeConnectivity}(M)$$

This ensures that items resurfaced are not just old, but are **valuable, forgotten, and associatively rich**.
