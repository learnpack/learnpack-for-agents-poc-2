---
readingTime:
  minutes: 1.81
  words: 453
fkglResult: 9.99
---

# 02.0 Arquitectura MCP

Comprender la arquitectura del **Protocolo de Contexto del Modelo (MCP)** es clave para entender cómo los agentes se conectan a capacidades externas de manera estandarizada y reutilizable. Esta lección profundiza en las tres primitivas principales del servidor, el flujo de solicitudes a través del sistema y cómo los clientes descubren lo que los servidores ofrecen.

---

## Las Tres Primitivas Principales del Servidor

Un **servidor** MCP expone tres tipos fundamentales de capacidades al cliente y, en última instancia, al agente:

- **Herramientas**: Son acciones que el agente puede invocar para realizar tareas. Piénsalas como funciones que hacen algo, como leer un archivo, crear un ticket o ejecutar una consulta en una base de datos. Las herramientas son donde MCP extiende la llamada a funciones estandarizando cómo se describen y llaman estas acciones.

- **Recursos**: Son objetos de datos que el servidor expone para que el agente los lea como contexto. Por ejemplo, el contenido de un archivo, un registro de base de datos o un documento. Los recursos proporcionan al agente información que puede usar para tomar decisiones o generar respuestas.

- **Solicitudes (Prompts)**: Son plantillas de solicitudes reutilizables definidas por el servidor que el host puede ofrecer al usuario. Por ejemplo, una solicitud como "resumir esta solicitud de extracción" puede estandarizarse y reutilizarse en diferentes agentes y hosts.

Cada primitiva tiene un rol claro, permitiendo integraciones modulares y predecibles.

---

## Cómo Fluyen las Solicitudes en MCP

La comunicación entre el host, cliente y servidor sigue una secuencia clara:

```mermaid
sequenceDiagram
    participant Agent as Agente (en Host)
    participant Client as Cliente
    participant Server as Servidor

    Agent->>Client: Decide invocar una herramienta o acceder a un recurso
    Client->>Server: Envía solicitud estandarizada
    Server-->>Client: Ejecuta y devuelve resultado
    Client-->>Agent: Proporciona resultado como contexto
```

Este flujo asegura que las decisiones del agente se ejecuten a través de la conexión cliente-servidor, con resultados que se retroalimentan como contexto para un razonamiento adicional.

---

## Descubrimiento e Introspección

Antes de que un agente pueda usar cualquier capacidad, el cliente debe descubrir lo que el servidor ofrece. Esto se realiza mediante **introspección**:

- El cliente envía una solicitud de descubrimiento al servidor.
- El servidor responde con una lista legible por máquina de sus herramientas, recursos y solicitudes.
- Cada herramienta incluye un **nombre**, **descripción** y **esquema de entrada** que detalla qué argumentos espera.

Este paso explícito de descubrimiento es crucial porque:

- Hace que las capacidades sean predecibles y auditables.
- El agente solo puede usar lo que puede ver y entender.
- Previene invocaciones ciegas o inseguras.

Por ejemplo, un servidor MCP de GitHub podría exponer una herramienta `create_issue`, un recurso `repository_file` y una plantilla de solicitud `review_pull_request`, cada uno con descripciones detalladas y requisitos de entrada.

---

## Por Qué Esta Arquitectura Importa

Al estandarizar estas primitivas y el flujo de solicitudes, MCP transforma herramientas aisladas en un ecosistema cohesivo. Los agentes pueden descubrir y usar dinámicamente capacidades a través de múltiples servidores sin código personalizado. Esto conduce a integraciones que son:

- **Reutilizables**: Escribe una vez, usa en cualquier lugar.
- **Escalables**: Añade fácilmente nuevos servidores o clientes.
- **Seguras**: El descubrimiento explícito y contratos claros reducen riesgos.

En conjunto, las tres primitivas, el flujo de solicitudes y el paso de descubrimiento permiten que un agente trate cualquier servidor compatible como una extensión predecible y bien descrita de sus propias capacidades.