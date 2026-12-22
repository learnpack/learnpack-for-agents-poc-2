---
readingTime:
  minutes: 1.27
  words: 318
fkglResult: 11.25
---

# 00.0 Welcome to Vectorial Databases

Imagine searching for information by typing exact words and getting no useful results because the words you used don't exactly match the stored text. This is a common frustration with traditional keyword searches.

## Why Semantic Similarity Search Matters

Semantic similarity search goes beyond matching exact words. It helps systems understand the *meaning* behind your query and find information that is related in concept, even if the exact words differ.

For example, if you ask, "What's the company's policy on remote work?" a keyword search might only find documents containing the phrase "remote work." But semantic search can find documents about "flexible work arrangements," "distributed teams," or "work from home guidelines" because they share the same meaning.

![GENERATING: Conceptual illustration showing two search methods: on the left, a keyword search finds only exact word matches highlighted in documents; on the right, a semantic similarity search finds documents with related meanings even if different words are used, represented by clusters of related documents connected by arrows, color-coded to differentiate keyword matches and semantic matches, with annotations explaining the concept](/.learn/assets/a1fxn7vf31b)

## The Challenge with Traditional Databases

Traditional SQL and NoSQL databases excel at exact matches and structured queries but struggle with semantic similarity because:

- They rely on matching keywords or exact values.
- They cannot measure the "closeness" of meanings between texts.
- They lack the ability to index or search based on meaning.

## What This Course Will Cover

Throughout this course, you will learn:

- Why traditional databases fall short for semantic similarity search.
- What vectorial databases are and how they store data as vectors (embeddings) paired with metadata.
- How vector search works under the hood, including distance metrics and indexing techniques.
- How data is structured in vector databases to improve search results.

These concepts form the foundation of modern semantic search systems and AI-powered retrieval applications.