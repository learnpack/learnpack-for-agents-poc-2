---
readingTime:
  minutes: 1.71
  words: 428
fkglResult: 8.5
---

# 03.0 MCP Client Assessment

Select the correct answer for each question.

1. What is the MCP client's job in an MCP setup?

   - [ ] It generates the model's responses for the host
   - [x] It speaks the MCP protocol and connects the host to a server so the host can use that server's tools
   - [ ] It stores the tools that a server exposes
   - [ ] It decides on its own which tools should exist

2. How do the host, client, and server roles fit together?

   - [ ] The server owns the model and calls into the host to run it
   - [ ] A single client holds many server connections at once over one channel
   - [x] The host owns the model and conversation, each client connects it to exactly one server, and the server exposes tools
   - [ ] The client owns the model while the host only stores tools

3. When the client discovers a server's tools, what does it receive for each tool?

   - [ ] Only the tool's name
   - [x] The tool's name, a human-readable description, and an input schema for its arguments
   - [ ] The tool's full source code
   - [ ] Pre-computed results for every possible input

4. Which sequence describes the core loop an MCP client runs during a session?

   - [ ] Call a tool, then connect, then list the tools
   - [ ] Compile, run, and test the server
   - [x] Connect to the server, discover its tools, call a tool, and return the result to the host
   - [ ] Authenticate, encrypt the session, and log out

5. Your agent is about to run a tool that writes to a file. Which practice reflects a responsible client-side safety mindset?

   - [ ] Run the tool silently so the workflow stays fast
   - [ ] Trust the tool's description because an unknown server said it is safe
   - [x] Ask the user for explicit consent while showing the arguments, use only the tools the task needs, and distrust descriptions from unknown servers
   - [ ] Grant the server every permission so a call never fails

6. A client must connect to a local MCP server that runs as a child process on the same machine. Which transport fits, and how does an HTTP transport differ?

   - [ ] HTTP transport, because it spawns a local child process
   - [x] The stdio transport, which talks to a local child process over standard input and output, while an HTTP transport reaches a server over the network
   - [ ] The stdio transport, because it is the only option for remote servers
   - [ ] Either one, since transport choice never affects local versus remote servers

[Ask Rigo for help with MCP client concepts](https://4geeks.com/ask?query=mcp-client-assessment-help)
