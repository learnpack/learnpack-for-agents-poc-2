---
readingTime:
  minutes: 1.45
  words: 362
fkglResult: 11.96
---

# 03.0 Vectorial Database Assessment

Select the correct answer for each question.

1. Why can a SQL database not perform semantic similarity search efficiently?

   - [ ] SQL databases cannot store text longer than 255 characters
   - [ ] SQL requires all data to be in JSON format
   - [x] SQL is designed for exact matches and range queries, not for finding items that are semantically close to a query
   - [ ] SQL databases do not support indexing

2. What does an embedding (vector) represent?

   - [ ] A compressed image of the original document
   - [ ] A unique identifier assigned to each record
   - [ ] A keyword index of the most frequent words in a document
   - [x] A numerical representation of the meaning of a piece of text, where similar meanings produce similar vectors

3. Why is approximate nearest neighbor (ANN) search used instead of exact nearest neighbor search?

   - [x] Exact search compares every stored vector to the query, which is too slow at scale; ANN trades a small accuracy loss for a massive speed gain
   - [ ] ANN always returns more accurate results than exact search
   - [ ] Exact search requires all vectors to have the same dimension, which limits its use
   - [ ] ANN is used because vector databases cannot store enough vectors for exact search to work

4. Which distance metric measures the angle between two vectors and is most commonly used for text embeddings?

   - [ ] Euclidean distance
   - [ ] Manhattan distance
   - [ ] Dot product
   - [x] Cosine similarity

5. A RAG system indexes both Python and JavaScript documentation. Without metadata filtering, a Python question sometimes retrieves JavaScript answers. What is the root cause?

   - [ ] The vector database is storing duplicate records
   - [ ] The embedding model cannot process code
   - [x] The same concept described in two languages produces nearly identical vectors, so vector similarity alone cannot distinguish them
   - [ ] The similarity threshold is set too high

6. What is a collection in a vector database?

   - [ ] A SQL table that stores vector embeddings as a column type
   - [ ] A list of the top-K most similar vectors returned by a search
   - [x] A logical container for points that share the same vector dimension and distance metric
   - [ ] A cache layer that stores recent search results for faster retrieval

[Ask Rigo about vector databases](https://4geeks.com/ask?query=vectorial-database-assessment)
