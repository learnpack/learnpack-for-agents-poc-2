---
readingTime:
  minutes: 1.96
  words: 489
fkglResult: 9.95
---

# 02.1 Structuring Your Data

In vector databases, how you organize and store your data is just as important as how you search it. Let's explore the anatomy of a record, the role of collections, and how combining metadata filtering with vector search sharpens your results.

## Anatomy of a Record

Every item stored in a vector database is a **record** composed of three essential parts:

1. **Unique ID**: A distinct identifier for the record, like "prod123" or "func456".
2. **Vector (Embedding)**: A high-dimensional numerical representation (e.g., a 768-dimensional float array) encoding the semantic meaning of the item.
3. **Payload (Metadata)**: Arbitrary JSON data providing context about the vector, such as category, brand, language, or date.

> **Why is the payload important?**
>
> Vectors alone are just numbers without meaning to humans or applications. The payload gives the vector context, making the retrieved results actionable and understandable.

![GENERATING: Technical diagram illustrating a vector database record structure: a box labeled "Record" containing three parts labeled "Unique ID", "Vector (embedding)" with a 768-dimensional vector icon, and "Payload (metadata)" showing JSON fields like category, language, and price. Multiple records are grouped inside a larger box labeled "Collection" enforcing same vector dimension and distance metric. Arrows indicate how queries include vector and filter metadata to retrieve relevant records efficiently. The diagram uses clean lines, blue and gray color scheme, and clear labels to show relationships and data flow.](/.learn/assets/xj5kkriqqr)

### Example

Imagine a product record:

```json
{
  "id": "prod123",
  "vector": [0.12, -0.87, 0.34, ...],
  "payload": {
    "category": "shoes",
    "brand": "Nike",
    "price": 120
  }
}
```

Here, the vector encodes the product description's meaning, while the payload tells us it's a Nike shoe costing $120.

## Collections: Organizing Your Records

A **collection** is a logical container grouping records that share the same vector dimension and distance metric. Think of it like a specialized table in SQL:

- All vectors in a collection have the same size (e.g., 768 floats).
- All vectors use the same similarity measure (e.g., cosine similarity).

This consistency is crucial because different embedding models produce vectors of different sizes and require different distance metrics.

### Example

You might have two collections:

- `python_functions`: stores embeddings of Python code snippets using cosine similarity.
- `js_functions`: stores JavaScript snippets with their own vector dimension and metric.

## Metadata Filtering: Precision Meets Semantics

Vector search finds semantically similar items, but sometimes you need to narrow results by context. This is where **metadata filtering** shines.

### Why Combine Filtering with Vector Search?

Consider a code search tool indexing both Python and JavaScript functions. The function `get_user_by_id` might be described similarly in both languages, producing nearly identical vectors. Without filtering, a search for this function could return results from both languages.

By adding a filter like `payload.language == "python"`, you restrict results to Python code only, improving relevance.

### How It Works

Your query includes both the vector and a filter object specifying metadata constraints:

```json
{
  "vector": [0.12, -0.87, ...],
  "filter": {"language": "python", "module": "auth"}
}
```

The database first applies the filter to narrow down candidates, then performs vector similarity search within that subset.

