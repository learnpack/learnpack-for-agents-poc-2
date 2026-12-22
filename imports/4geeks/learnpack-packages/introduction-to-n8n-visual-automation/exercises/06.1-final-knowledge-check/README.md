---
readingTime:
  minutes: 0.79
  words: 198
fkglResult: 6.21
---

# 06.1 Final Knowledge Check

Select the correct answer for each question.

---

1. What type of node in n8n is used to start a workflow manually?

   - [ ] Edit Fields node
   - [x] Manual Trigger node
   - [ ] IF node
   - [ ] Action node

2. In n8n, what does an IF node do?

   - [ ] Creates new data fields
   - [ ] Starts the workflow
   - [x] Checks a condition and routes the workflow based on true or false
   - [ ] Connects two nodes

3. How does data flow between nodes in an n8n workflow?

   - [ ] Data is created only at the start and remains static
   - [x] Each node receives input from the previous node, processes it, and produces output for the next node
   - [ ] Data flows randomly between nodes
   - [ ] Nodes do not share data

4. What is the correct way to reference data from a previous node in n8n?

   - [ ] $json.fieldName
   - [ ] {{ fieldName }}
   - [x] {{ $json.fieldName }}
   - [ ] $fieldName

5. If an IF node condition is "value > 5" and the input value is 3, which path executes?

   - [ ] True path
   - [x] False path
   - [ ] Both paths
   - [ ] Neither path

6. Which of the following best describes the purpose of an Edit Fields node?

   - [ ] To start the workflow
   - [ ] To check conditions
   - [x] To create or modify data fields
   - [ ] To connect nodes