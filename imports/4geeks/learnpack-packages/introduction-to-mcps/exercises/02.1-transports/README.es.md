# 02.1 Transportes

En el Protocolo de Contexto del Modelo (MCP), un **transporte** es el canal de comunicación que conecta el cliente y el servidor. Mientras que el protocolo define los mensajes intercambiados, el transporte define cómo esos mensajes viajan entre los participantes.

Comprender las diferencias entre los transportes te ayuda a elegir el adecuado para tu configuración MCP, equilibrando velocidad, localización y seguridad.

## Los Dos Principales Transportes MCP

### 1. Transporte stdio

- **Local y rápido:** El servidor se ejecuta como un proceso hijo de la aplicación anfitriona.
- La comunicación ocurre a través de las corrientes estándar de entrada y salida del servidor (stdin/stdout).
- No hay red involucrada, por lo que no se necesita autenticación.
- Soporta una única conexión de cliente.

**Ejemplo:** Un asistente de codificación integrado en un IDE podría lanzar un servidor de sistema de archivos local sobre stdio para leer y escribir archivos al instante.

**Fragmento de implementación:**

```js
const { spawn } = require('child_process');
const server = spawn('mcp-filesystem-server');

// Enviar una solicitud al servidor
server.stdin.write(JSON.stringify(request));

// Escuchar las respuestas del servidor
server.stdout.on('data', (data) => {
  // Manejar la respuesta del servidor
});
```

### 2. Transporte HTTP Streamable

- **Remoto y multi-cliente:** El servidor se ejecuta en una máquina remota y se accede a través de HTTP.
- Soporta múltiples clientes conectándose simultáneamente.
- Requiere autenticación y autorización para asegurar el acceso.
- Adecuado para servicios compartidos accesibles a través de una red.

**Ejemplo:** Una empresa podría alojar un servidor MCP de documentos internos sobre HTTP Streamable, permitiendo que los asistentes de todos los empleados consulten documentos de forma segura.

**Ejemplo de solicitud HTTP:**

```http
POST /mcp/request HTTP/1.1
Authorization: Bearer <token>
Content-Type: application/json

{ "tool": "search_docs", "input": { "query": "MCP transports" } }
```

## Elegir el Transporte Adecuado

| Escenario                         | Transporte Recomendado | Razón                                      |
|----------------------------------|-----------------------|--------------------------------------------|
| Local, usuario único, en máquina  | stdio                 | Rápido, simple, no necesita red ni autenticación |
| Servicio compartido, remoto, multiusuario | HTTP Streamable       | Soporta múltiples clientes, requiere autenticación |

La división stdio-local y HTTP-remoto mencionada arriba es el caso común más que una regla estricta — HTTP Streamable también puede ejecutarse contra un servidor en tu propia máquina — pero ajustar el transporte a si el servidor es local y de un solo usuario o compartido y en red es lo que mantiene una configuración rápida y segura.

**Nota de seguridad:** Exponer capacidades sensibles sobre HTTP sin la autenticación adecuada es un riesgo serio. Siempre asegura los servidores remotos y considera la autenticación como parte de la elección del transporte y no como un añadido posterior.