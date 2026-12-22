import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function main() {
  // Create a Client instance
  const client = new Client({ name: "my-client", version: "1.0.0" });

  // Connect to the local MCP server using stdio transport
  const transport = new StdioClientTransport({
    command: "node",
    args: ["server.js"],
  });
  await client.connect(transport);

  // Discover the server's tools and list them
  const { tools } = await client.listTools();
  for (const tool of tools) {
    console.log(`Tool: ${tool.name}`);
  }

  // Call the 'add' tool with example arguments
  const result = await client.callTool({ name: "add", arguments: { a: 5, b: 7 } });

  // Print the result returned by the tool
  for (const block of result.content) {
    if (block.type === "text") {
      console.log(block.text);
    }
  }

  // Close the connection
  await client.close();
}

main().catch(console.error);
