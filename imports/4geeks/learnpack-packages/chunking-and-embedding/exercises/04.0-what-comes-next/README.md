---
readingTime:
  minutes: 1.36
  words: 339
fkglResult: 14.84
---

# 04.0 What Comes Next

You've now mastered the essential skills of **chunking** and **embedding** — the foundational steps that transform raw documents into meaningful, searchable vectors powering Retrieval-Augmented Generation (RAG) systems.

## How Chunking and Embedding Fit Into RAG Systems

![GENERATING: Conceptual illustration of the RAG ingestion pipeline showing raw documents entering a chunking process that splits text into meaningful segments, followed by an embedding model converting each chunk into vectors stored in a vector database, with arrows indicating flow towards retrieval and LLM synthesis. The illustration uses color-coded boxes for each stage and annotations explaining the role of each component.](/.learn/assets/57e9keh9mv7)

This pipeline is the backbone of any effective RAG system. Good chunking ensures that each vector represents a focused idea, while accurate embeddings place these ideas in a semantic space where relevant information can be retrieved efficiently.

## What Comes Next

With these skills, you are ready to:

- **Build Complete RAG Systems:** Integrate your ingestion pipeline with retrieval components and large language models (LLMs) to create intelligent assistants that answer questions based on your data.

- **Explore Agents and Orchestration:** Learn how to use agents like LangGraph to orchestrate retrieval and generation, enabling more dynamic and context-aware applications.

- **Evaluate and Improve:** Apply evaluation frameworks to continuously measure and enhance your RAG pipeline’s performance using metrics like Recall@k and Faithfulness.

- **Practice and Experiment:** Start small projects by chunking and embedding your own documents, storing them in Qdrant, and building query interfaces to solidify your understanding.

## Resources to Keep Learning

- [MTEB Leaderboard](https://huggingface.co/spaces/mteb/leaderboard) — stay updated on the latest embedding model rankings to choose the best model for your use case.

- [Sentence Transformers Documentation](https://www.sbert.net/) — dive deeper into open-source embedding models and their applications.

- [Ragas Framework](https://docs.ragas.io/) — explore tools for evaluating RAG pipelines comprehensively.

With the foundational skills you have built in this course, you are ready to integrate chunking and embedding into a complete RAG pipeline and measure its quality with confidence.