---
readingTime:
  minutes: 1.43
  words: 357
fkglResult: 8.5
---

# 03.0 MCP Concepts Assessment

Select the correct answer for each question.

1. What core problem is the Model Context Protocol designed to solve?

   - [ ] It makes language models generate code faster
   - [x] It replaces hand-written, one-off integrations between every agent and every tool with a single shared standard
   - [ ] It removes the need for an agent to decide when to call a tool
   - [ ] It stores an agent's long-term memory

2. How does MCP relate to the function calling you already know?

   - [ ] It replaces function calling entirely
   - [ ] It is an older technique that function calling made obsolete
   - [x] It extends function calling by standardizing how tools are exposed, discovered, and reached across apps
   - [ ] It only works with models that cannot do function calling

3. In an MCP setup, which statement about the roles is correct?

   - [x] The host, through a client, consumes the capabilities a server exposes
   - [ ] The server reaches into the host to run the agent
   - [ ] A single client connects to many servers at once over one connection
   - [ ] The server decides when to invoke the agent

4. Which trio correctly names the three core primitives a server can expose?

   - [ ] Clients, Hosts, Transports
   - [ ] Requests, Responses, Errors
   - [x] Tools, Resources, Prompts
   - [ ] Functions, Variables, Schemas

5. A capability must run on a shared remote machine and be reachable by many users' agents at once. Which transport fits, and what does it require?

   - [ ] stdio, and it requires no authentication
   - [ ] stdio, because it supports multiple remote clients
   - [x] Streamable HTTP, and because it is reachable over the network it requires authentication
   - [ ] Streamable HTTP, and it never needs authentication

6. Your agent is about to run a tool that deletes a customer record. Which practice reflects using MCP responsibly?

   - [ ] Run it silently so the workflow stays fast
   - [ ] Trust the tool's description because the server said it is safe
   - [x] Have the host ask for explicit consent while showing the actual arguments, and only grant the server the privileges its job needs
   - [ ] Give the server full admin access so it never fails on permissions

[Ask Rigo for help with MCP concepts](https://4geeks.com/ask?query=mcp-concepts-assessment-help)