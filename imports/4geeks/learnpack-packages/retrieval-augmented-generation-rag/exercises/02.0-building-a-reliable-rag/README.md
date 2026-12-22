---
readingTime:
  minutes: 1.54
  words: 385
fkglResult: 11.26
---

# 02.0 Building a Reliable RAG

Building a reliable Retrieval-Augmented Generation (RAG) system is like tuning a finely crafted instrument: every detail matters to produce clear, trustworthy answers. In this lesson, you'll learn **four essential best practices** that transform a basic RAG pipeline into a dependable AI assistant.

---

## 1. Let the LLM Synthesize Multiple Chunks

Instead of picking a single "best" document chunk, allow the language model to **synthesize information from multiple retrieved chunks**. The LLM excels at combining pieces of information to form a coherent, accurate response.

**Why it matters:** Manually selecting one chunk risks missing important context. The model’s reasoning ability is your asset.

**Example:** If three chunks each contain partial details about a product feature, the LLM can merge them into a complete answer.

---

## 2. Write Effective System Prompts

Always include **explicit instructions** in the system prompt that guide the LLM on how to use the retrieved context.

**Key instructions to include:**
- Use only the provided context to answer.
- Cite which chunk supports your answer.
- If the context lacks the answer, say "I don't know."

**Example system prompt:**

```text
You are a product support assistant. Answer using only the retrieved context below. Do not use information from your training data. If the context does not answer the question, respond with: "I could not find information about that in our documentation." Always indicate which document section supports your answer.
```

This clarity reduces hallucination and builds user trust.

---

## 3. Control Chunk Count and Quality

Keep the number of chunks **low and focused** to avoid the "lost in the middle" problem, where relevant information gets buried in a long context window.

**Tips:**
- Prioritize high-quality, semantically rich chunks.
- Avoid overwhelming the LLM with too many chunks.

**Example:** An e-commerce chatbot retrieving 15 product description chunks might miss the updated price if it’s buried in the middle. Reducing to 4 well-chosen chunks improves accuracy.

---

## 4. Instruct the LLM on Fallback Behavior

Tell the model to **admit when it does not know** rather than guessing or hallucinating.

**Why:** When retrieval returns no useful context, the LLM’s default is to generate plausible but potentially incorrect answers.

**Instruction example:** "If the context does not contain the answer, say 'I don't know.'"

This honesty enhances reliability and user confidence.

---

## Bringing It All Together

These best practices shift your approach from simply feeding data to the model, to **orchestrating a dialogue between retrieval and generation** that prioritizes accuracy and trustworthiness.

By mastering these, you ensure your RAG system respects the boundaries of its knowledge and communicates clearly when answers aren’t available.