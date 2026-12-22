---
readingTime:
  minutes: 1.52
  words: 381
fkglResult: 9.54
---

# 01.1 Discovering and Calling Tools

Understanding how an MCP client discovers the tools a server offers and safely calls them is crucial for building secure and effective applications. This lesson dives into the **discovery** and **calling** phases of the client’s core loop, highlighting the importance of explicit consent and least privilege.

---

## Discovering Tools

Once connected, the client asks the server for a list of available tools. Each tool comes with:

- **Name:** The identifier used to call the tool.
- **Description:** A human-readable explanation of what the tool does.
- **Input Schema:** A JSON schema describing the arguments the tool accepts.

This information helps the client and host decide which tool fits a task and how to prepare the arguments.

![GENERATING: Conceptual illustration showing an MCP client discovering tools from a server, displaying tool names, descriptions, and input schemas to the user, then requesting explicit consent before calling a selected tool with arguments, highlighting the safety mindset of least privilege and user approval](/.learn/assets/oohcpootvh)

With those tool details in hand, the client can print them out so a human can see exactly what the server exposes.

### Example: Listing Tools

```typescript
async function discoverTools(client) {
  const { tools } = await client.listTools();
  for (const tool of tools) {
    console.log(`Tool: ${tool.name}`);
    console.log(`Description: ${tool.description}`);
    console.log('Input Schema:', JSON.stringify(tool.inputSchema, null, 2));
  }
  return tools;
}
```

This function fetches and prints each tool’s details, helping users understand what capabilities the server exposes.

---

## Calling Tools with Safety

Calling a tool executes real code on the server, which can have side effects like writing files or sending requests. Therefore, the client must:

- **Ask for explicit user consent** before calling a tool, showing the tool name and arguments.
- **Apply least privilege** by only calling tools necessary for the task.
- **Never blindly trust** tool descriptions from unknown or untrusted servers.

### Example: Calling a Tool with Consent

```typescript
async function callToolWithConsent(client, toolName, args) {
  // Prompt user for consent
  const consent = await getUserConsent(toolName, args); // Implement UI prompt
  if (!consent) {
    console.log('User denied consent. Aborting call.');
    return null;
  }

  // Validate arguments against the tool's input schema (simplified here)
  if (!validateArgs(toolName, args)) {
    throw new Error('Arguments do not match tool input schema');
  }

  // Call the tool
  const result = await client.callTool({ name: toolName, arguments: args });

  // Display result content
  for (const block of result.content) {
    if (block.type === 'text') {
      console.log(block.text);
    }
  }
  return result;
}
```

This pattern ensures safety by involving the user and validating inputs before executing potentially impactful operations.

---

## Practical Scenario

Imagine an IDE assistant that wants to write a file. It discovers a tool named `write_file` with inputs for `path` and `content`. Before calling it, the assistant prompts the user:

> "Do you want to run 'write_file' with path='/src/app.js' and content='...' ?"

Only if the user agrees does the client proceed, protecting against unintended actions.

By pairing discovery with a safe calling discipline, you ensure your MCP client acts responsibly and effectively, bridging hosts and servers with trust and clarity.