---
readingTime:
  minutes: 1.3
  words: 326
fkglResult: 12.12
---

# 03.0 Qdrant Knowledge Check

Select the correct answer for each question.

1. What is a **collection** in Qdrant?

   - [ ] A list of the top-K search results returned by a query
   - [ ] A JSON file that stores vector embeddings on disk
   - [x] A container for points that share the same vector dimension and distance metric
   - [ ] A Python object that holds the Qdrant client configuration

2. A developer creates a Qdrant collection with size=768 and then tries to upsert points from an embedding model that outputs 1536-dimensional vectors. What happens?

   - [ ] Qdrant automatically truncates the vectors to fit the 768-dimension limit
   - [ ] The upsert succeeds but search results are inaccurate
   - [x] Qdrant rejects every upsert with a dimension mismatch error
   - [ ] The collection is automatically resized to 1536 dimensions

3. Which Qdrant feature allows filtering search results by metadata without running a separate query?

   - [ ] HNSW graph traversal
   - [ ] The size parameter in VectorParams
   - [x] Payload filtering using FieldCondition inside a Filter object
   - [ ] The distance parameter in VectorParams

4. What does the upsert method do when called with a point ID that already exists in the collection?

   - [ ] It raises an error — existing points cannot be overwritten
   - [ ] It creates a duplicate point with the same ID
   - [x] It replaces the existing point's vector and payload with the new values
   - [ ] It merges the new payload with the existing payload

5. Which distance metric should be used when creating a Qdrant collection that will store text embeddings from a model trained with cosine similarity?

   - [ ] Euclidean
   - [ ] Manhattan
   - [ ] Dot product
   - [x] Cosine

6. A developer needs to remove a specific outdated document chunk from Qdrant. Which method handles this correctly?

   - [ ] The upsert method with an empty vector
   - [ ] The set_payload method with an empty payload
   - [ ] The create_collection method to rebuild the collection without the chunk
   - [x] The delete method with the point ID in points_selector

[Ask Rigo for help with Qdrant concepts](https://4geeks.com/ask?query=help-me-understand-qdrant-core-concepts-and-operations)
