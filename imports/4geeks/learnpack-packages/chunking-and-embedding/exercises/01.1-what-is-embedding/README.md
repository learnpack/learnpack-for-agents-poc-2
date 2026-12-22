---
readingTime:
  minutes: 1.77
  words: 443
fkglResult: 9.73
---

# 01.1 What Is Embedding

Embedding models are the heart of turning text into something machines can understand and search efficiently. They convert chunks of text into fixed-length numeric vectors that capture the **semantic meaning** of the content.

## What Does an Embedding Model Do?

Imagine you have a sentence like "The cat sat on the mat." An embedding model transforms this sentence into a list of numbers (a vector), for example, `[0.12, 0.85, 0.33, ...]`. Each number represents a coordinate in a high-dimensional space where similar meanings are close together.

![GENERATING: Conceptual illustration of embedding models transforming text chunks into fixed-length numeric vectors represented as points in a high-dimensional semantic space, where semantically similar texts cluster together, shown as colored clusters with arrows indicating the transformation from raw text to vectors](/.learn/assets/togsdqtcovk)

This means that sentences with similar meanings will have vectors that are close to each other, enabling effective **semantic search**.

## Key Parameters of Embedding Models

- **Output Dimension**: This is the length of the vector the model produces. For example, the model `all-MiniLM-L6-v2` outputs vectors with 384 dimensions. Your vector database (like Qdrant) must be configured to store vectors of this size.

- **Maximum Token Length**: Most embedding models have a limit on how many tokens (roughly words or word pieces) they can process at once. For example, a common limit is 512 tokens. If your text chunk is longer, the model will silently truncate it, embedding only the first part. This can cause retrieval problems if important information is beyond the limit.

- **Intended Domain**: Some models are trained specifically for certain types of text, like code or general prose. Choosing a model suited to your content improves embedding quality.

## Best Practices for Using Embeddings

- **Chunk Size Matters**: Make sure your chunks fit within the model's token limit to avoid silent truncation.

- **Use the Same Model for Documents and Queries**: Embeddings from different models live in different semantic spaces. Mixing them leads to meaningless similarity scores and poor search results.

- **Let the LLM Synthesize Answers**: Instead of manually picking the "best" chunk from search results, let your language model combine information from multiple retrieved chunks. This leverages the LLM's strength in synthesis.

## Example Scenario

Suppose you embed your documents using `all-MiniLM-L6-v2` but accidentally embed user queries with `text-embedding-3-small`. The vectors won't be comparable, and your search results will be random and irrelevant.

Together, choosing the right model, matching it across documents and queries, and sizing your chunks within its token limit forms the foundation for embeddings that power reliable semantic search.