---
readingTime:
  minutes: 1.63
  words: 407
fkglResult: 8.3
---

# 01.0 What Is Chunking

Chunking is the process of breaking a large document into smaller, meaningful pieces called **chunks**. Each chunk should be **self-contained**, meaning it can be understood on its own without needing to read surrounding text. This step is crucial in the RAG ingestion pipeline because it determines how your data will be represented and retrieved later.

## Why Does Chunking Matter?

- **Too large chunks**: When chunks are too big, their embeddings average many ideas, making them vague and less precise for retrieval.
- **Too small chunks**: When chunks are too small, they lose context and become hard to interpret alone (e.g., a sentence fragment like "as mentioned earlier" without the earlier content).

Finding the right chunk size depends on the document type and use case.

## Common Chunking Strategies

1. **Fixed-size chunking**: Splitting text every N characters or tokens, optionally with some overlap. Simple but blind to content structure.
2. **Sentence-based chunking**: Splitting at sentence boundaries. Better for prose but sentences vary in length.
3. **Paragraph-based chunking**: Splitting at paragraph breaks. Respects natural content units.
4. **Semantic chunking**: Using embedding models to detect topic shifts and split accordingly. Highest quality but more complex and costly.

## Five Chunking Anti-Patterns to Avoid

1. **Chunks too large or too small**: Avoid extremes; tailor chunk size to document type.
2. **Splitting mid-sentence or mid-paragraph**: Creates orphaned text that embeddings cannot represent well.
3. **Not cleaning content**: Boilerplate like headers, menus, or disclaimers pollute embeddings.
4. **No chunk context**: Chunks referencing other parts without including context confuse retrieval.
5. **Embedding Q&A pairs as single chunks**: Embeddings become ambiguous, reducing retrieval quality.

## Practical Tips

- Use **overlap** between chunks (e.g., 10-20%) to avoid cutting concepts in half.
- Add **context injection** by including document titles or section headings in chunks.
- Always **clean** your text before chunking to remove noise.
- Keep **chunk count low and quality high**: retrieving too many chunks at once causes the LLM to lose information buried in the middle — a problem known as **"lost in the middle"**. Fewer, high-quality chunks consistently outperform many noisy ones.

## Examples

- A legal contract chunk is longer than a chat message chunk because of the different content density.
- Overlapping sentences between chunks ensures queries about boundary topics hit relevant chunks.

By mastering chunking strategies and avoiding these anti-patterns, you build the foundation for embeddings that are precise, focused, and effective at retrieval time.