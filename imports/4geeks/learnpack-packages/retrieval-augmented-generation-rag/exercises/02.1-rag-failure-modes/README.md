---
readingTime:
  minutes: 1.69
  words: 422
fkglResult: 10.8
---

# 02.1 RAG Failure Modes

Retrieval-Augmented Generation (RAG) systems are powerful but can falter when common pitfalls, or **anti-patterns**, degrade their output quality. Understanding these failure modes is essential to building reliable AI assistants that provide accurate, trustworthy answers.

---

## Retrieval-Side Anti-Patterns

These issues arise from how documents are chunked and prepared for retrieval:

1. **Chunks Too Large**: When chunks contain excessive irrelevant information, the model struggles to focus. For example, an e-commerce chatbot receiving a 5-paragraph chunk mixing product specs and marketing copy may produce confused answers.

2. **Chunks Too Small**: Over-fragmented chunks lose context. A chunk with only "as we saw earlier" is meaningless alone, causing hallucinations or guesses.

3. **Ignoring Natural Content Boundaries**: Splitting paragraphs mid-sentence breaks semantic flow. A legal assistant receiving half a sentence about a precedent cannot reason properly.

4. **Unclean Content**: Boilerplate headers, navigation menus, or HTML artifacts pollute embeddings, leading to irrelevant retrievals. For instance, a news assistant retrieving site navigation text instead of article content.

5. **No Chunk Context**: Chunks without source metadata (title, section) make it hard for the model to cite or reason about provenance.

---

## Embedding and Retrieval Anti-Patterns

6. **Embedding Questions with Answers**: Indexing FAQ pairs as "Q:... A:..." confuses semantic search by mixing question and answer vectors.

7. **Not Filtering by Metadata**: Without filters, similar descriptions in different languages (e.g., Python vs. JavaScript functions) may be indistinguishable, causing wrong retrievals.

8. **Blindly Trusting Top-1 Similarity**: The closest vector isn't always the best answer; re-ranking or considering the top-K results improves relevance.

9. **No Similarity Threshold**: Returning the least-dissimilar chunk even when irrelevant leads to confident but incorrect answers.

---

## Data Poisoning: A Critical Risk

**Data poisoning** occurs when attackers inject crafted, misleading content into the knowledge base to manipulate model responses. For example, a competitor uploading false product specs to skew chatbot answers.

### Mitigation Strategies:

- **Validate and Sanitize Content at Ingestion**: Check documents for suspicious or malformed data before indexing.
- **Restrict Write Access**: Only trusted users can add or modify knowledge base content.
- **Audit Retrieved Chunks**: Monitor for anomalous patterns or unexpected content.
- **Monitor Model Behavior**: Detect sudden shifts in output that may indicate poisoning.

Every anti-pattern ultimately reduces retrieval precision or clarity of instructions, leading to degraded output quality. Data poisoning is a trust problem: since the LLM trusts retrieved context, the context must be trustworthy.

Good RAG hygiene—careful chunking, filtering, thresholding, and content validation—prevents most failures and keeps your system reliable.