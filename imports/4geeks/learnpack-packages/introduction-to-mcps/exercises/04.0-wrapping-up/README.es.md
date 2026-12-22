# 04.0 Conclusión

Ahora puedes explicar qué es el Protocolo de Contexto del Modelo y por qué convierte el enredado problema de integración M×N en uno manejable M+N. Puedes describir los roles de anfitrión, cliente y servidor, nombrar las tres primitivas del servidor (herramientas, recursos y avisos), seguir cómo una solicitud fluye a través del descubrimiento y la invocación, elegir entre los transportes stdio y HTTP transmisible, y aplicar los hábitos de uso responsable de consentimiento explícito, privilegio mínimo y desconfianza hacia servidores desconocidos.

## Qué sigue

Esta base conceptual es exactamente en la que te apoyas la primera vez que conectas un servidor MCP real a un asistente o IDE. Es el modelo mental detrás de configurar un editor para comunicarse con un sistema de archivos o servidor de GitHub, decidir si una capacidad debe estar detrás de stdio o HTTP, y revisar las descripciones de herramientas de un servidor de terceros antes de confiarle acciones reales. El siguiente paso natural es hacerlo concreto: instalar un servidor MCP existente en un anfitrión que lo soporte, observar cómo un cliente descubre sus herramientas y rastrear una llamada a una herramienta desde el aviso de consentimiento hasta el resultado.

Para continuar, estas referencias valen la pena para marcarlas:

- [Sitio del Protocolo de Contexto del Modelo](https://modelcontextprotocol.io)
- [Especificación MCP](https://modelcontextprotocol.io/specification/latest)
- [Servidores y SDKs MCP en GitHub](https://github.com/modelcontextprotocol)

Todo lo demás que construyas con MCP — escribir tus propios servidores, conectar nuevas herramientas, asegurar despliegues remotos — se basa en los mismos roles, primitivas y flujo que ahora entiendes.