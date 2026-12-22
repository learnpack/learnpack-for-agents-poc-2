---
readingTime:
  minutes: 2.05
  words: 513
fkglResult: 8.74
---

# 02.0 Measuring RAG Quality

Understanding how well your Retrieval-Augmented Generation (RAG) pipeline performs is crucial to building reliable AI systems. Two essential metrics help you evaluate this: **Recall@k** and **Faithfulness**. Together, they provide a powerful lens to diagnose where your system excels or needs improvement.

![GENERATING: Conceptual illustration showing two overlapping circles labeled "Recall@k (Retrieval Quality)" and "Faithfulness (Generation Quality)" with four quadrants representing combinations of high/low values. Arrows indicate how low recall leads to retrieval issues, low faithfulness leads to hallucination, and the overlap represents a well-functioning RAG pipeline. The diagram uses color coding to differentiate failure modes and success, with annotations explaining each quadrant.](/.learn/assets/1t5cy38bs8z)

---

## What is Recall@k?

**Recall@k** measures whether the correct document chunk appears within the top *k* retrieved results for a query.

- If the relevant chunk is in the top *k* results, Recall@k = 1.
- Otherwise, Recall@k = 0.

For example, if you set *k* = 5, Recall@5 checks if the right chunk is among the first five retrieved.

**Why it matters:**
- A low Recall@k means your retrieval step is missing the right information.
- Causes include poor chunking, misaligned embedding models, or insufficient filtering.
- Do not rely blindly on the **top-1** result — the most relevant chunk may appear at position 2 or 3; retrieving k = 3–5 improves coverage.
- Always set a **minimum similarity score threshold** to filter out low-confidence matches; a threshold that is too low passes irrelevant chunks to the LLM.

## What is Faithfulness?

**Faithfulness** measures whether the language model’s generated answer accurately reflects the retrieved context.

- High Faithfulness means the answer is grounded in the retrieved chunks.
- Low Faithfulness indicates the model is hallucinating or ignoring the context.

**Why it matters:**
- Even with perfect retrieval, a model can produce incorrect answers if it doesn’t use the context properly.

## Diagnosing Pipeline Failures with Both Metrics

| Recall@k | Faithfulness | Interpretation | Suggested Fix |
|----------|--------------|----------------|---------------|
| Low      | Low          | Retrieval and generation both failing | Improve chunking and embedding; strengthen system prompt |
| Low      | High         | Rare case; retrieval poor but model uses context well | Focus on retrieval improvements |
| High     | Low          | Retrieval good but model hallucinates | Improve system prompt to enforce context usage |
| High     | High         | Pipeline working well | Maintain and monitor |

## How to Compute Recall@k

1. Prepare a test set of questions with known answers.
2. Identify the "ground truth" chunk containing the answer.
3. Run your retrieval for each question.
4. Check if the ground truth chunk is in the top *k* results.
5. Average over all questions to get Recall@k.

## Practical Example

Imagine a question: "What is the refund window for digital products?"

- Ground truth chunk ID: 47
- Retrieved chunks: [23, 47, 91]

Since chunk 47 is in the top 3, Recall@3 = 1 for this query.

If the model answers "The refund window is 60 days" but the chunk states "30 days," Faithfulness = 0.

By measuring Recall@k and Faithfulness together, you gain a precise diagnostic picture of where your RAG pipeline succeeds and where it needs work — retrieval, generation, or both.