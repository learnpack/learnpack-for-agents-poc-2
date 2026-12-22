---
readingTime:
  minutes: 1.59
  words: 397
fkglResult: 7.8
---

# 01.1 Core Qdrant Concepts

![GENERATING: Conceptual illustration of Qdrant's data model showing a collection containing multiple points, each with a vector and payload. The search flow is represented by a query vector compared against point vectors, filtered by payload metadata, returning the top matching points. The illustration uses color coding to differentiate collections, points, vectors, and payloads, with annotations explaining each component and the search process.](/.learn/assets/swh0ync3x6)

## Understanding the Building Blocks of Qdrant

In Qdrant, mastering the core vocabulary is essential to effectively use the database for semantic search and RAG applications. Let's explore the fundamental components: **collections**, **points**, **vectors**, and **payloads**.

### What is a Collection?

A **collection** is like a container or a table that holds many points. All points in a collection share the same **vector dimension** and **distance metric**. Think of it as a folder where all files have the same format.

- **Vector dimension**: The size of the embedding vector (e.g., 768 for many text models).
- **Distance metric**: How similarity is measured (e.g., cosine, dot product, Euclidean).

### What is a Point?

A **point** is a single record in Qdrant. It consists of three parts:

1. **ID**: A unique identifier (integer or UUID).
2. **Vector**: The embedding array representing the semantic meaning.
3. **Payload**: A JSON object containing metadata like title, source, language, or version.

#### Example of a Point

```json
{
  "id": 42,
  "vector": [0.12, -0.87, 0.34, ...],
  "payload": {
    "title": "Authentication Guide",
    "url": "/docs/auth",
    "language": "en",
    "version": "v3"
  }
}
```

### Types of Vectors

Qdrant supports three vector types, each suited for different use cases:

- **Dense vectors**: Fixed-length float arrays, the standard for semantic search (e.g., text embeddings).
- **Sparse vectors**: Mostly zeros, efficient for keyword or hybrid search.
- **Multivectors**: Matrices of vectors per point, used in token-level interaction models like ColBERT.

For most text search tasks, **dense vectors** are the right choice. Sparse vectors are useful when combining keyword and semantic search, while multivectors are advanced and used for precise token-level matching.

### How Does Search Work?

When you perform a search, Qdrant compares your **query vector** against all point vectors in the collection using the collection's distance metric. You can also filter results by payload fields to narrow down the search.

This combination allows you to retrieve semantically similar items enriched with metadata, enabling powerful applications like filtering social media posts by language or tweets by topic.

Together, collections, points, and vectors form the foundation that makes Qdrant's semantic search both flexible and powerful.