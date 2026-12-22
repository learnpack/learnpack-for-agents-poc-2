---
readingTime:
  minutes: 1.72
  words: 429
fkglResult: 9.59
---

# 02.0 Setting Up Collections

## Connecting to Qdrant and Creating Your First Collection

Setting up your Qdrant collections with the right **vector size** and **distance metric** is more than just a technical step—it's the foundation that ensures your semantic search will be both accurate and efficient. Now that you understand the core concepts of collections, points, vectors, and payloads, it's time to put that knowledge into practice.

![GENERATING: Technical diagram showing a Qdrant client connecting to a Qdrant server, creating a collection named "my_collection" with vector size 768 and distance metric cosine. The collection is represented as a container holding points, each with a vector and payload. Arrows indicate the flow from client commands to collection creation and storage. Labels highlight vector size, distance metric, and collection name, illustrating the setup process clearly.](/.learn/assets/ugkkpsmqy3t)

### Connecting to a Qdrant Instance

To start working with Qdrant, you need to connect your Python application to a running Qdrant instance. This can be a local server, a cloud-hosted instance, or an in-memory client for testing.

```python
from qdrant_client import QdrantClient

# Connect to a local Qdrant server running on default port 6333
client = QdrantClient(host="localhost", port=6333)

# Or create an in-memory client for testing purposes
# client = QdrantClient(":memory:")
```

### Creating a Collection

A **collection** in Qdrant is a container for points that share the same vector dimension and distance metric. When creating a collection, you must specify:

- **size**: The dimension of the vectors you will store (e.g., 768 for many text embeddings).
- **distance**: The metric used to measure similarity between vectors.

Example of creating a collection:

```python
from qdrant_client.models import VectorParams, Distance

client.create_collection(
    collection_name="my_collection",
    vectors_config=VectorParams(size=768, distance=Distance.COSINE),
)
```

### Choosing the Right Distance Metric

The **distance metric** determines how Qdrant measures similarity between vectors. Choosing the correct metric is crucial for meaningful search results.

- **Cosine**: Measures the angle between vectors, focusing on direction rather than magnitude. This is the most common choice for text embeddings.
- **Dot Product**: Considers both direction and magnitude, useful when vector length encodes confidence or relevance.
- **Euclidean**: Measures straight-line distance, often used for image or audio embeddings trained with L2 loss.

**Tip:** Always check your embedding model's documentation to know which distance metric it was trained with.

### Checking and Managing Collections

Before creating a collection, it's good practice to check if it already exists to avoid errors:

```python
if not client.collection_exists("my_collection"):
    client.create_collection(
        collection_name="my_collection",
        vectors_config=VectorParams(size=768, distance=Distance.COSINE),
    )
```

If you need to delete a collection (note this is irreversible and deletes all stored points):

```python
client.delete_collection("my_collection")
```

### Why Getting This Right Matters

- The **vector size** must match your embedding model's output dimension exactly. Mismatches cause errors when upserting points.
- The **distance metric** affects search accuracy and relevance.
- Collections are immutable in these parameters; changing them requires recreating the collection.

With your collections properly set up, you are ready to start populating them with data and performing semantic searches.