---
readingTime:
  minutes: 1.16
  words: 289
fkglResult: 11.3
---

# 03.0 RAG Knowledge Check

Select the correct answer for each question.

1. What structural limitation of LLMs does RAG primarily solve?

   - [ ] They cannot process queries in multiple languages
   - [ ] They require fine-tuning for every new task
   - [x] They cannot access information created after their training cutoff
   - [ ] They are too slow for real-time production use

2. Which is the correct sequence of stages in the RAG pipeline?

   - [ ] Augment, Retrieve, Generate
   - [ ] Generate, Augment, Retrieve
   - [ ] Retrieve, Generate, Augment
   - [x] Retrieve, Augment, Generate

3. What should a RAG system's system prompt instruct the LLM to do when retrieved context does not answer the query?

   - [ ] Generate the most plausible response from training data
   - [x] Say "I don't know" rather than hallucinate
   - [ ] Return all retrieved chunks verbatim to the user
   - [ ] Re-run the retrieval with a broader query

4. What is data poisoning in a RAG system?

   - [ ] Uploading duplicate documents to the knowledge base
   - [ ] Using chunks that exceed the context window limit
   - [x] Injecting malicious content into the knowledge base to manipulate model responses
   - [ ] Forgetting to apply a similarity threshold during retrieval

5. Why should the number of retrieved chunks be kept low and focused?

   - [ ] To reduce the cost of vector database storage
   - [ ] To stay within the embedding model's input limit
   - [x] To prevent the "lost in the middle" problem where relevant content gets buried
   - [ ] To avoid triggering the similarity threshold

6. What does re-ranking do in a RAG pipeline?

   - [ ] Converts the user query into a vector embedding
   - [ ] Removes outdated documents from the knowledge base
   - [ ] Splits documents into smaller chunks before indexing
   - [x] Scores retrieved chunks a second time to surface the most relevant results

[Ask Rigo about this topic](https://4geeks.com/ask?query=retrieval-augmented-generation-rag)
