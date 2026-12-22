---
readingTime:
  minutes: 1.42
  words: 354
fkglResult: 9.49
---

# 01.0 Why RAG Exists

Large Language Models (LLMs) like GPT are powerful but face two key **structural limitations** that impact their usefulness in real-world applications:

## 1. Training Cutoff
LLMs are trained on data collected up to a certain point in time. This means they **cannot access any information created or updated after their training cutoff date**. For example, a model trained in 2022 won't know about events or product releases in 2023.

## 2. Hallucination
When uncertain or lacking relevant information, LLMs sometimes generate plausible-sounding but **incorrect or fabricated answers**. This phenomenon is called **hallucination** and can mislead users if not properly managed.

## Why Fine-Tuning Isn't Always the Answer
Fine-tuning involves retraining the model on new data to update its knowledge. However, this approach has drawbacks:

- **Expensive and slow:** Each update requires significant computational resources and time.
- **Behavior vs. facts:** Fine-tuning adjusts the model's behavior but doesn't guarantee accurate factual updates.
- **Not practical for dynamic or private knowledge:** Frequent updates or proprietary data are hard to incorporate efficiently.

## What is RAG?
**Retrieval-Augmented Generation (RAG)** is a technique that **retrieves relevant documents at query time and inserts them into the prompt**, allowing the LLM to generate responses grounded in up-to-date and specific information.

This means the model doesn't need to "know" the answer beforehand; it reasons over the provided context.

## Why RAG Works
- **Separation of concerns:** The LLM handles reasoning, while an external database stores knowledge.
- **Dynamic updates:** The knowledge base can be updated independently without retraining the model.
- **Grounded generation:** Responses are based on retrieved documents, reducing hallucination.

## Examples
- A customer support team updates their refund policy quarterly. With fine-tuning, each update requires retraining. With RAG, updating the knowledge base suffices, and the model retrieves the latest policy instantly.

- A medical research assistant needs to answer questions about last month's studies. Fine-tuning would require rebuilding the model, but RAG indexes new papers overnight, providing immediate access.

This lesson has equipped you with a clear understanding of why RAG is a strategic solution to the inherent limitations of LLMs.