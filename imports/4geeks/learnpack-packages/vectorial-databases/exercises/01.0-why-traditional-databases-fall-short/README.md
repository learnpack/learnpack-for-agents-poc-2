---
readingTime:
  minutes: 1.29
  words: 322
fkglResult: 10.78
---

# 01.0 Why Traditional Databases Fall Short

When you search for information using traditional databases like SQL or NoSQL, the system looks for exact matches or specific patterns in the data. But what happens when you want to find information that is *similar in meaning* rather than an exact word match? This is where traditional databases struggle.

## What SQL and NoSQL Databases Do Well

- **SQL databases** excel at structured queries: finding exact matches, filtering by ranges, and joining tables based on keys.
- **NoSQL databases** like MongoDB or Redis are optimized for fast key lookups, document retrieval, or time-series data.

Both rely on matching exact values or keywords.

## The Challenge of Semantic Similarity

Semantic similarity means finding text that *means the same thing* even if the words differ. For example, "car" and "automobile" have the same meaning but are different words.

Traditional databases cannot perform semantic similarity search effectively because:

- There is no column or index for "meaning".
- Queries like `WHERE description = 'running shoes'` only find exact matches.
- Operators like `LIKE` match substrings but not meaning.
- Full-text search matches keywords but cannot understand concepts.

## Why LIKE and Full-Text Search Are Not Enough

- `LIKE` searches for substrings, so "run" matches "running" but not "jogging".
- Full-text search indexes keywords but treats "heart attack" and "cardiac arrest" as different because they share no keywords.

## Semantic Similarity Requires a Different Approach

Finding semantically similar items means comparing the *meaning* of the query to every stored item, which is fundamentally different from exact lookups or scans.

## Examples

- A SQL query `WHERE description = 'running shoes'` returns no results if the product is named "training footwear." A semantic search would find it because the meanings are close.
- A MongoDB full-text search for "cardiac arrest" does not return documents about "heart attack," but semantic search would.

Understanding these limitations explains why a new kind of database — a vector database — was created to handle semantic similarity search.

