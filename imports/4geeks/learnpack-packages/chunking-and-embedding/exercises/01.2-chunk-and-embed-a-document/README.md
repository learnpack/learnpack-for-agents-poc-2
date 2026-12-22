---
readingTime:
  minutes: 0.85
  words: 212
fkglResult: 11.21
---

# 01.2 Chunk and Embed a Document

In this lesson, you'll put theory into practice by implementing two essential functions for a Retrieval-Augmented Generation (RAG) pipeline: **chunking** a document with overlap and **embedding** each chunk.

## Why Chunk and Embed?

Raw documents are often too large to embed as a whole. Chunking splits the text into manageable pieces, and embedding converts each piece into a numeric vector that captures its meaning. Overlapping chunks help preserve context at the boundaries.

## The Task

You will implement:

- `chunk_document(text, chunk_size, overlap)`: Splits the input text into chunks of at most `chunk_size` characters, with `overlap` characters repeated between adjacent chunks.
- `ingest(text, chunk_size, overlap)`: Uses `chunk_document` to split the text, then embeds each chunk using the provided `embed(text)` function, returning a list of dictionaries with each chunk and its vector.

## Provided Embedding Function

```python
# Mock embedding function simulating a real embedding model

def embed(text):
    # Returns a deterministic 4-dimensional vector for any input string
    h = hash(text) % 1000
    return [h / 1000, (h * 3 % 1000) / 1000, (h * 7 % 1000) / 1000, (h * 11 % 1000) / 1000]
```

This function returns a fixed-length vector representing the semantic content of the text chunk.

## Example Implementation

```python
def chunk_document(text, chunk_size, overlap):
    chunks = []
    start = 0
    text_length = len(text)

    while start < text_length:
        end = start + chunk_size
        chunk = text[start:end]
        chunks.append(chunk)
        start += chunk_size - overlap

    return chunks

def ingest(text, chunk_size, overlap):
    chunks = chunk_document(text, chunk_size, overlap)
    embedded_chunks = [{"chunk": chunk, "vector": embed(chunk)} for chunk in chunks]
    return embedded_chunks

# Sample usage
sample_text = "Hello world. This is a test document to demonstrate chunking and embedding."
result = ingest(sample_text, chunk_size=20, overlap=5)

for item in result:
    print(f"Chunk: '{item['chunk']}' -> Vector: {item['vector']}")
```

### What Happens Here?
- The text is split into chunks of up to 20 characters.
- Each chunk overlaps the previous one by 5 characters to maintain context.
- Each chunk is embedded into a 4-dimensional vector.

## Why Overlap?
Overlap ensures that important information near chunk boundaries isn't lost or split awkwardly, improving retrieval quality.

