---
readingTime:
  minutes: 2.09
  words: 523
fkglResult: 11.4
---

# 02.1 Embedding Strategies by Use Case

In Retrieval-Augmented Generation (RAG) systems, choosing the right **embedding strategy** is crucial for effective retrieval and user satisfaction. Different use cases demand different approaches to chunking documents and selecting embedding models. Let's explore four common scenarios and how to tailor your strategy for each.

![GENERATING: Conceptual illustration mapping four RAG use cases to their chunking approaches and embedding models, showing an internal chatbot linked to paragraph chunking with context injection and a fast model, product search linked to short chunks with attribute payloads and a high-quality model, support ticket routing linked to single-chunk tickets with a short-text optimized model, and personalized recommendations linked to fixed-size chunks and aggregated user history with domain-specific embeddings. Color-coded arrows indicate trade-offs between model size, latency, and retrieval quality, with annotations explaining each relationship.](/.learn/assets/h2rxvujbryu)

---

## 1. Internal Chatbot or Knowledge Base

- **What to embed:** Document paragraphs along with section titles to preserve context.
- **Chunking approach:** Paragraph-level chunking with **context injection** (adding section titles or document headers to chunks).
- **Suggested model:** `all-MiniLM-L6-v2` — a fast, general-purpose model balancing speed and quality.

**Example:** A company wiki with policy documents benefits from paragraph chunks enriched with section titles. This enables precise retrieval without incurring high latency.

---

## 2. Semantic Product or Catalog Search

- **What to embed:** Product names, descriptions, and attributes.
- **Chunking approach:** Short chunks (1–3 sentences) with structured attributes stored as payload filters.
- **Suggested model:** `text-embedding-3-small` (OpenAI) — higher quality for precise search.

**Example:** An e-commerce site embeds "Blue leather running shoes, breathable mesh upper" as a chunk. Payload includes `{ "category": "footwear", "brand": "Nike", "price_range": "mid", "in_stock": true }`. Users can combine semantic search with attribute filters like brand and price.

---

## 3. Customer Support Ticket Routing

- **What to embed:** Full support ticket text plus resolution category.
- **Chunking approach:** Each ticket as a single chunk (tickets are short).
- **Suggested model:** `paraphrase-MiniLM-L6-v2` — optimized for short texts.

**Example:** A ticket about "double charges" is embedded and matched against past tickets resolved by the billing team, enabling automatic routing.

---

## 4. Personalized Recommendations

- **What to embed:** Item descriptions as fixed-size chunks and aggregated user interaction history.
- **Chunking approach:** Fixed-size chunks for items; user history embedded separately.
- **Suggested model:** `text-embedding-ada-002` or domain-specific models capturing nuanced preferences.

**Example:** Spotify embeds song metadata and user listening history to recommend tracks tailored to individual tastes.

---

## Balancing Model Size, Latency, and Retrieval Quality

- **Small/Fast models** (e.g., `all-MiniLM-L6-v2`, 384 dimensions): Low latency and cost, suitable for high-volume internal tools.
- **Mid-size models** (e.g., `text-embedding-3-small`, 1536 dimensions): Higher quality, moderate cost, ideal for customer-facing applications.
- **Large/Multilingual models** (e.g., `multilingual-e5-large`): Necessary for multilingual knowledge bases, with higher cost and latency.

**Key principle:** Always design your chunking and payload schema together to maximize retrieval effectiveness.

By understanding these embedding strategies and their trade-offs, you can tailor your RAG pipeline to your specific use case, balancing speed, cost, and retrieval quality effectively.