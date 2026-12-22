---
readingTime:
  minutes: 1.45
  words: 363
fkglResult: 9.58
---

# 02.1 Upsert and Search

## Building Your First Qdrant Storage and Search Layer in Python

Let's dive into putting your Qdrant knowledge into action! In this lesson, you'll learn how to create an in-memory Qdrant client, set up a collection, insert (upsert) points with vectors and metadata, and implement a search function that retrieves the most relevant results.

### Why In-Memory?
Using an in-memory Qdrant client is perfect for testing and development because it requires no external setup and cleans up automatically when your program ends.

![GENERATING: Conceptual illustration showing a Qdrant client connected to an in-memory database, creating a collection named "knowledge_base" with vector size 4 and cosine distance. The collection contains points, each with an ID, a 4-dimensional vector, and a payload with metadata like title. An arrow shows a search query vector entering the collection, and the top-K closest points' payloads being returned as search results. The illustration uses color-coded boxes and arrows to represent components and data flow clearly.](/.learn/assets/mo0sq1sgfhj)

---

### Step 1: Create an In-Memory Qdrant Client

Start by importing the necessary classes and creating a client that lives only during your script's execution.

```python
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct

# Create an in-memory Qdrant client
client = QdrantClient(":memory:")
```

---

### Step 2: Create a Collection

Create a collection named **knowledge_base** with vectors of size 4 and using the cosine distance metric. This matches the dimension of our sample vectors.

```python
client.create_collection(
    collection_name="knowledge_base",
    vectors_config=VectorParams(size=4, distance=Distance.COSINE),
)
```

---

### Step 3: Prepare and Upsert Points

We have a list of documents, each with an ID, a 4-dimensional vector, and a payload containing metadata like the title.

```python
DOCUMENTS = [
    {"id": 1, "vector": [0.1, 0.8, 0.3, 0.5], "payload": {"title": "Intro to RAG"}},
    {"id": 2, "vector": [0.9, 0.1, 0.7, 0.2], "payload": {"title": "SQL Basics"}},
    {"id": 3, "vector": [0.2, 0.7, 0.4, 0.6], "payload": {"title": "Vector Search"}},
    {"id": 4, "vector": [0.8, 0.2, 0.6, 0.3], "payload": {"title": "Neural Networks"}},
]

points = [
    PointStruct(id=doc["id"], vector=doc["vector"], payload=doc["payload"])
    for doc in DOCUMENTS
]

client.upsert(collection_name="knowledge_base", points=points)
```

This operation inserts or updates points in the collection.

---

### Step 4: Implement a Search Function

Create a function that takes a query vector and returns the payloads of the top-K most similar points.

```python
def search(client, query_vector, top_k):
    results = client.search(
        collection_name="knowledge_base",
        query_vector=query_vector,
        limit=top_k,
    )
    return [hit.payload for hit in results]
```

---

### Step 5: Test Your Search

Try searching with a vector close to some of the stored points and retrieve the top 2 results.

```python
print(search(client, [0.1, 0.9, 0.2, 0.4], top_k=2))
```

Expected output:

```python
[{'title': 'Intro to RAG'}, {'title': 'Vector Search'}]
```

---

Try changing the query vector or the number of results (top_k) to see how the search results vary — the results shift as vectors move closer or farther from each other in the high-dimensional space.

This lesson builds the foundation for storing and retrieving semantic data efficiently.