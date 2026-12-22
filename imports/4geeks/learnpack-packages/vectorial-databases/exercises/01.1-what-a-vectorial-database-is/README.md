---
readingTime:
  minutes: 1.62
  words: 404
fkglResult: 11.74
---

# 01.1 What a Vectorial Database Is

When you hear "vector database", think of a specialized storage system designed to hold and search data based on **meaning** rather than exact words. But what exactly does it store?

![GENERATING: Technical diagram showing a vector database record structure: a unique ID box connected to an embedding vector represented as a multi-dimensional numeric array, and a payload box containing metadata fields such as product ID, title, category, and URL. Arrows indicate the relationship between the ID, vector, and payload, emphasizing how they form a complete record used for semantic search and retrieval. The diagram uses clear labels and color coding to differentiate components, aiding understanding of how vector databases store and organize data.](/.learn/assets/n7jgqp0r96n)

## The Core of a Vector Database: Records

Each record in a vector database combines two essential parts:

1. **Embedding Vector**: This is a fixed-length list of numbers (for example, a 768-dimensional float array) that encodes the semantic meaning of a piece of data — like text, images, or audio. Instead of storing the raw text "Lightweight running shoes with cushioned soles," the database stores a vector that captures the essence of that description in a high-dimensional space.

2. **Payload**: This is the metadata attached to the vector, providing context and actionable information. It can include product IDs, titles, categories, URLs, timestamps, or any other relevant details.

Together, these form a record with a unique ID, the embedding vector, and the payload.

## Why Both Parts Matter

- The **embedding vector** allows the database to find items that are semantically similar — meaning they "mean" the same thing, even if the words differ.
- The **payload** makes the retrieved results useful by providing human-readable information and context.

For example, in an e-commerce app, the vector might represent the meaning of a product description, while the payload includes the product name, price, and category.

## Common Use Cases

- **Semantic Search**: Find documents or products that match a user's intent, not just keywords. For example, Spotify recommending songs similar in mood or genre based on vector similarity.
- **Recommendation Systems**: Suggest items related to what a user liked, like Instagram showing posts similar to those a user engaged with.
- **Retrieval-Augmented Generation (RAG)**: Retrieve relevant knowledge chunks from a vector database to augment AI-generated responses.

Understanding this record structure is essential for preparing data to be indexed and queried effectively in vector databases.