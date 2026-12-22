---
readingTime:
  minutes: 1.78
  words: 445
fkglResult: 11.34
---

# 01.1 The RAG Pipeline

Understanding how Retrieval-Augmented Generation (RAG) works in practice is key to building reliable AI assistants. This lesson breaks down the **three stages** of the RAG pipeline: **Retrieve**, **Augment**, and **Generate**. You'll see how each stage contributes to producing grounded, accurate responses.

---

## Stage 1 — Retrieve

The first step is to convert the user's query into a **vector embedding** using a model like OpenAI's `text-embedding-ada-002`. This embedding captures the semantic meaning of the query.

Next, this vector is used to search a **vector database** (e.g., Qdrant) for the top-K document chunks that are semantically similar to the query.

```python
query_embedding = await embed_query(user_query)
retrieved_chunks = await vector_db.search(query_embedding, top_k=5)
```

This retrieval ensures the system fetches context closely matching the user's intent, not just keyword matches.

## Stage 2 — Augment

The retrieved chunks are then **injected into the prompt** alongside the user's query. This augmented prompt includes clear system instructions to guide the language model on how to use the context.

```markdown
System: You are a support assistant. Use only the context below to answer. If the context does not contain the answer, say 'I don't know.'

[Context: chunk 1 text... chunk 2 text... chunk 3 text...]

User: {userQuery}
```

This explicit augmentation helps the model ground its response in the retrieved data, reducing hallucination.

## Stage 3 — Generate

Finally, the augmented prompt is passed to the LLM to generate a response.

```python
response = await llm.generate(prompt=augmented_prompt)
```

The model synthesizes information from multiple chunks, improving answer accuracy and relevance.

---

## Visualizing the RAG Pipeline

```mermaid
flowchart TD
    A[User Query] --> B[Embed Query to Vector]
    B --> C[Vector Database Search]
    C --> D[Retrieve Top-K Chunks]
    D --> E[Augment Prompt with Context]
    E --> F[LLM Generates Response]
    F --> G[User Receives Answer]
```

This diagram shows the flow from the user's question through embedding, retrieval, augmentation, and generation, ending with the final answer.

---

## Current Trends Enhancing the RAG Pipeline

- **Hybrid Search:** Combines vector similarity with keyword-based methods (like BM25) to capture both semantic and exact matches.

- **Re-ranking:** A second model re-scores the top retrieved chunks to surface the most relevant ones before generation.

- **Query Rewriting:** Uses an LLM to rephrase or decompose complex queries, improving retrieval recall.

- **Agentic RAG:** An intelligent agent decides dynamically when and what to retrieve, optimizing efficiency.

These techniques refine retrieval quality, which directly impacts the reliability and relevance of the generated responses.

---

Understanding this pipeline equips you to design RAG systems that effectively bridge the knowledge gap in LLMs by grounding their answers in up-to-date, relevant information.