# 02.0 Construyendo un Cliente en TypeScript

Construir un cliente MCP en TypeScript es tu puerta de entrada para conectar aplicaciones o agentes a servidores potentes que exponen herramientas útiles. Con el SDK oficial MCP para TypeScript, puedes crear un cliente que establece una conexión, descubre lo que el servidor ofrece y se prepara para llamar a esas herramientas de forma segura.

![GENERANDO: Ilustración conceptual que muestra un cliente MCP en TypeScript creando una instancia de cliente, seleccionando el transporte stdio para iniciar un proceso de servidor local, conectándose al servidor y listando las herramientas disponibles por nombre, destacando el flujo mínimo de conexión y listado como la base para interacciones posteriores](/.learn/assets/yzh3za8hvol)

## Configurando tu Cliente MCP

Primero, instala el paquete del SDK MCP:

```bash
pnpm install @modelcontextprotocol/sdk
```

Luego, importa las clases necesarias de cliente y transporte en tu archivo TypeScript:

```typescript
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
```

## Creando el Cliente y Elegiendo un Transporte

Para crear un cliente, instancia la clase `Client` con un nombre y versión que identifiquen tu cliente al servidor durante el handshake:

```typescript
const client = new Client({ name: "my-client", version: "1.0.0" });
```

Luego, elige un transporte. Para servidores locales, el **transporte stdio** es ideal. Inicia el servidor como un proceso hijo y se comunica a través de los flujos estándar de entrada/salida:

```typescript
const transport = new StdioClientTransport({
  command: "node",
  args: ["server.js"],
});
```

Esta configuración es perfecta para entornos de desarrollo donde tu cliente y servidor corren en la misma máquina.

Con el cliente y transporte listos, solo se necesitan unas pocas líneas para abrir la conexión y ver lo que el servidor ofrece.

## El Flujo Mínimo de Conexión y Listado

Con el cliente y transporte preparados, puedes conectarte al servidor y listar sus herramientas disponibles:

```typescript
await client.connect(transport);

const { tools } = await client.listTools();
for (const tool of tools) {
  console.log("Herramienta:", tool.name);
}

await client.close();
```

Este flujo mínimo establece la conexión, descubre las capacidades del servidor y cierra la sesión limpiamente.

## Por Qué Esto Importa

Este flujo mínimo de conectar y listar es la base de todas las interacciones del cliente MCP. Permite que tu cliente entienda qué puede hacer el servidor antes de decidir qué herramientas llamar. Esta separación mantiene tu aplicación anfitriona aislada de los detalles del protocolo y permite interacciones seguras y explícitas.

Esta configuración mínima del cliente — crear, conectar, listar, cerrar — es el esqueleto confiable sobre el que se construye cualquier cliente MCP más completo, incluyendo uno que llama a herramientas.