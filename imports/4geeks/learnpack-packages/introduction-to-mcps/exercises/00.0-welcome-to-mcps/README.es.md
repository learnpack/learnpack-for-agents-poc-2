# 00.0 Bienvenido a MCPs

Imagina que tienes múltiples agentes inteligentes, cada uno diseñado para realizar tareas específicas, y muchas herramientas o sistemas externos con los que necesitan interactuar. Sin una forma estándar de conectarlos, te enfrentas al **problema de cableado M×N**: cada agente necesita una integración única con cada herramienta, lo que conduce a una maraña de conexiones únicas que son difíciles de construir y mantener.

**¿Qué es el problema de cableado M×N?**

- Si tienes **M** agentes y **N** herramientas, podrías terminar escribiendo **M×N** integraciones separadas.
- Este enfoque no escala y rápidamente se vuelve inmanejable.

**¿Por qué los agentes necesitan sistemas externos?**

Los agentes son poderosos, pero su utilidad está limitada por lo que pueden acceder. Por ejemplo:

- Un asistente de codificación que necesita leer y editar archivos en tu repositorio de proyectos.
- Un chatbot de soporte al cliente que debe abrir, actualizar y cerrar tickets en un sistema de helpdesk.
- Un agente de análisis de datos que consulta el almacén de datos de una empresa para responder preguntas complejas.

Cada uno de estos escenarios requiere que el agente vaya más allá de sus capacidades centrales para interactuar con herramientas y datos externos.

**Presentamos el Protocolo de Contexto de Modelo (MCP)**

MCP es un **protocolo estándar abierto** diseñado para resolver este desafío de integración convirtiendo el problema M×N en un problema **M+N**. En lugar de construir una conexión única para cada par agente-herramienta, construyes cada integración de herramienta una vez, y cualquier agente compatible puede usarla.

Piensa en MCP como el **"USB-C para herramientas de IA"**: así como USB-C proporciona una interfaz universal para muchos dispositivos, MCP proporciona un lenguaje universal para que agentes y herramientas se comuniquen.

![GENERANDO: Ilustración conceptual de MCP como un conector universal que une múltiples agentes y herramientas, representados por formas coloridas conectadas a través de un hub central, simbolizando la simplificación de integraciones complejas en un estándar compartido](/.learn/assets/3i0tnclstjj)

**¿Qué aprenderás en este curso?**

- Qué es MCP y cómo extiende la llamada a funciones que ya conoces.
- Los roles de hosts, clientes y servidores en MCP.
- Las primitivas centrales del servidor: Herramientas, Recursos y Prompts.
- Cómo fluyen las solicitudes a través de la arquitectura MCP.
- Los transportes que MCP usa para conectar clientes y servidores.
- La mentalidad de uso responsable necesaria para implementaciones seguras y protegidas de MCP.

Este curso construirá tu base conceptual para que puedas entender y trabajar con configuraciones MCP con confianza.