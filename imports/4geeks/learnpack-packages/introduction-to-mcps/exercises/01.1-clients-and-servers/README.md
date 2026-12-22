---
readingTime:
  minutes: 1.69
  words: 422
fkglResult: 9.6
---

# 01.1 Clients and Servers

Understanding the roles of the **host**, **client**, and **server** is essential to grasp how MCP enables seamless integration between agents and external capabilities.

## The Three Participants

- **Host**: This is the application the user interacts with, such as an IDE like Visual Studio Code or a desktop assistant app. The host contains the agent and manages the user experience.

- **Client**: A connector inside the host that speaks MCP. Each client maintains a one-to-one connection with a server. The client acts as the bridge between the host's agent and the external server.

- **Server**: An external program exposing capabilities like tools, resources, or prompts. The client always initiates the connection, and the server primarily responds to the requests it receives.

Imagine the **host** as a laptop, each **client** as a USB port, and each **server** as a device plugged into those ports. The laptop consumes what each device offers, and multiple devices can be connected at once without conflict.

![GENERATING: Conceptual illustration of MCP architecture: a laptop labeled 'Host' containing multiple USB ports labeled 'Clients', each connected to different devices labeled 'Servers' representing filesystem, GitHub, and ticketing system servers. Arrows show data flow from the laptop through clients to servers, illustrating unidirectional consumption and modular integration. The illustration uses friendly colors and clear labels to make the abstract concept tangible and approachable.](/.learn/assets/zk42ggu8e8r)

This picture captures the shape of every MCP setup: one host coordinating many focused, independent connections.

## Direction of Interaction

The client always initiates the connection, and in the typical case the host (through its client) consumes what the server exposes. The server primarily responds to the requests it receives, though the protocol also lets it send certain requests and notifications back to the client when a capability calls for it. Because the client owns the connection, responsibility and security boundaries stay clear.

## Real-World Examples

- A mobile banking app (host) running a client connected to a payment gateway server, enabling secure transaction processing and account management.

- A smart home app (host) running a client connected to a lighting control server, allowing users to adjust lighting settings remotely and automate schedules.

## Why This Matters

This architecture allows modular, reusable integrations. One host can leverage many servers, each focused on a specific responsibility, without complex cross-wiring. Getting this shape right is what keeps each connection simple even as a single host grows to coordinate dozens of servers.