---
readingTime:
  minutes: 1.9
  words: 475
fkglResult: 9.82
---

# 02.0 Building with FastMCP

Building a FastMCP server is your gateway to exposing powerful capabilities to agents in a controlled and well-defined way. In this lesson, you'll learn how to install FastMCP, create a server instance, define tools with clear contracts, and run your server locally using stdio.

## Installing FastMCP

Before you start, ensure you have Python installed. Then, install FastMCP using pip:

```bash
uv add fastmcp
```

This package provides the tools you need to build your MCP server quickly and safely.

## Creating a Server Instance

To create a server, you instantiate the `FastMCP` class with a name that identifies your server. This name helps agents recognize the server's purpose.

```python
from fastmcp import FastMCP

mcp = FastMCP("My Server")
```

The diagram shows how a named server instance exposes a decorated function as a discoverable tool and talks to a single agent client over stdio.

## Defining a Tool

A tool is a capability your server exposes that agents can invoke to perform actions. In FastMCP, defining a tool is as simple as decorating a Python function with `@mcp.tool`.

### Why Use Type Hints and Docstrings?

- **Type hints** generate the tool's input schema, defining the parameter types the agent must supply when it calls the tool.
- **Docstrings** supply the tool's description and its per-parameter descriptions, telling the agent what the tool is for and what each argument means.

Here's an example of a simple tool that adds two numbers:

```python
@mcp.tool
def add(a: int, b: int) -> int:
    """Add two integers and return the result."""
    return a + b
```

This function, decorated as a tool, becomes a capability the agent can discover and invoke.

## Running the Server

By default, running your FastMCP server uses the stdio transport, which is ideal for local development and single-client scenarios.

```python
if __name__ == "__main__":
    mcp.run()
```

This command starts the server, listening for requests over standard input/output.

### When to Use HTTP Transport

For remote or multi-client deployments, you can run the server over HTTP:

```python
mcp.run(transport="http", host="0.0.0.0", port=8080)
```

However, HTTP servers are reachable over the network, so they require authentication and additional security measures before they are safe to expose.

With these pieces — a named server instance, tools defined by type hints and docstrings, and a transport chosen for how the server is reached — you can build a working MCP server that exposes clear, well-defined capabilities to agents.