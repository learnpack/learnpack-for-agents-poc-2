---
readingTime:
  minutes: 1.81
  words: 452
fkglResult: 10.29
---

# 02.0 Vector Search Under the Hood

Understanding how vector search operates beneath the surface equips you with a powerful lens to approach semantic similarity challenges. Let's dive into the core concepts that make vector search both effective and efficient.

![GENERATING: Conceptual illustration showing a high-dimensional semantic space with vectors represented as arrows pointing in different directions. The query vector is highlighted, with nearby vectors shown in green indicating high similarity, and distant vectors in red indicating low similarity. The illustration includes layers representing the HNSW index navigating from broad to fine neighborhoods, with arrows showing the search path narrowing down candidates efficiently. Annotations explain cosine similarity as angle measurement and the trade-off between exact and approximate search. The color-coded elements and simplified shapes help learners grasp the abstract concepts of vector search and indexing.](/.learn/assets/cddbt1n44ca)

## What Is Vector Search Trying to Solve?

Given a **query vector** (a numerical representation of your search input), the goal is to find the stored vectors that are **closest** in meaning. But how do we measure "closeness"?

## Distance Metrics: Measuring Similarity

A **distance metric** quantifies how similar or different two vectors are. Different metrics capture different notions of similarity:

- **Cosine Similarity**: Measures the angle between two vectors, ignoring their length. It focuses on direction, making it ideal for text embeddings where meaning is encoded in orientation rather than magnitude.

- **Dot Product**: Considers both angle and magnitude. Useful when vector length encodes confidence or importance.

- **Euclidean Distance**: Measures the straight-line distance between two points in space. Commonly used for image embeddings or dense numerical features.

### Example:

Imagine two sentences:

- "I love pizza"
- "Pizza is my favorite food"

Their vectors point in similar directions, so their **cosine similarity** is high, indicating semantic closeness.

## Exact vs. Approximate Nearest Neighbor Search

- **Exact Nearest Neighbor Search** compares the query vector to every stored vector to find the closest matches. While accurate, this approach is **impractical at scale** because it requires scanning millions of vectors.

- **Approximate Nearest Neighbor (ANN) Search** trades a tiny bit of accuracy for a huge speed boost. It returns "close enough" results in milliseconds, making it perfect for real-world applications.

## Why Indexing Matters: The Role of HNSW

Searching millions of vectors without an index is like finding a needle in a haystack by checking every straw. Indexing structures organize vectors to speed up search.

**HNSW (Hierarchical Navigable Small World)** is a graph-based index that:

- Navigates from broad to fine similarity layers.
- Quickly eliminates most candidates.
- Finds nearest neighbors efficiently.

Think of it like using a map with landmarks to find your destination without visiting every city.

These principles empower vector databases to find semantically relevant information quickly and accurately.