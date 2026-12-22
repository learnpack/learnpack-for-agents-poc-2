---
readingTime:
  minutes: 1.43
  words: 358
fkglResult: 9.51
---

# 03.0 Chunking and Embedding Assessment

Select the correct answer for each question.

1. What is the main consequence of creating document chunks that are too large?

   - [ ] The embedding model will refuse to process them
   - [ ] Vector databases cannot store embeddings with high dimensions
   - [x] The embedding averages too many ideas, making retrieval semantically vague
   - [ ] Large chunks are automatically split by the retrieval system at query time

2. Which practice best prevents the "lost in the middle" problem during retrieval?

   - [ ] Using the largest possible chunk size to maximize context
   - [ ] Embedding entire documents as single chunks
   - [ ] Applying fixed-size chunking without overlap
   - [x] Keeping retrieved chunk count low by focusing on fewer, high-quality chunks

3. What happens when a text chunk exceeds an embedding model's maximum token limit?

   - [ ] The model raises an error and rejects the chunk
   - [ ] The model automatically splits the chunk into two embeddings
   - [x] The model silently truncates the chunk, embedding only the first part
   - [ ] The model increases its output vector dimension to compensate

4. A RAG pipeline shows high Recall@k but low Faithfulness. What does this indicate?

   - [ ] The retrieval layer is failing to find relevant chunks
   - [ ] Both retrieval and generation need improvement
   - [x] Retrieval is working but the model is hallucinating or ignoring context
   - [ ] The embedding model is producing incorrect vectors

5. For semantic product catalog search requiring attribute filtering, which approach is recommended?

   - [ ] Embed the entire product catalog as one large chunk
   - [x] Use short chunks (1–3 sentences) with product attributes stored as payload filters
   - [ ] Embed only product names without descriptions
   - [ ] Use a multilingual model even for single-language catalogs

6. Why might you choose a large multilingual embedding model over a smaller general-purpose one?

   - [ ] It always produces lower latency and lower cost
   - [ ] It performs better on single-language technical documents
   - [x] It handles multilingual knowledge bases where users query in different languages
   - [ ] It requires less memory than small models when deployed at scale

[Ask Rigo for help if you need clarification on any of these concepts](https://4geeks.com/ask?query=can-you-help-me-understand-chunking-embedding-models-recall-at-k-faithfulness-and-embedding-strategies-in-rag-systems)