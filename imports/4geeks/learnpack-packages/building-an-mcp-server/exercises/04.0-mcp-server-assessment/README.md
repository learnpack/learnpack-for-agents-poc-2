---
readingTime:
  minutes: 1.28
  words: 319
fkglResult: 9.74
---

# 04.0 MCP Server Assessment

Select the correct answer for each question.

1. From the author's perspective, what is the main job of an MCP server?

   - [ ] To decide which language model an agent should use
   - [x] To expose a well-scoped set of capabilities and execute them on request
   - [ ] To store the agent's conversation history
   - [ ] To translate between two different agents

2. Which primitive should you expose when the agent only needs to read data with no side effects?

   - [ ] A tool
   - [x] A resource
   - [ ] A prompt
   - [ ] A transport

3. Why is invoking a tool considered neither free nor innocuous?

   - [ ] Because it always costs money
   - [ ] Because tools are slower than resources
   - [x] Because a tool executes real code on the host, so it can cause real effects
   - [ ] Because the agent cannot read the tool's result

4. A FastMCP server is started with the HTTP transport and no authentication, reachable on the network. Why is this a real vulnerability?

   - [ ] HTTP is slower than stdio
   - [x] Any client that can reach it can invoke every tool the server exposes
   - [ ] HTTP servers cannot define resources
   - [ ] The agent will ignore an unauthenticated server

5. What does the least-privilege pattern recommend for a filesystem tool a coding agent will use?

   - [ ] Give it read and write access to the entire disk for flexibility
   - [ ] Disable the tool whenever the agent is idle
   - [x] Scope it to the single directory the agent actually needs
   - [ ] Let the agent choose its own permissions at runtime

6. Beyond checking that an argument is well-formed, what does "validate context, not just input" mean for a tool?

   - [ ] Log every call to an external file
   - [ ] Retry the call until it succeeds
   - [x] Check who is asking and whether they are permitted before acting
   - [ ] Convert all inputs to strings first

[Ask Rigo for help with MCP server security](https://4geeks.com/ask?query=explain-mcp-server-security-and-best-practices)