# 02.2 Uso Responsable de MCP

En el mundo de MCP, invocar una herramienta no es solo una llamada de función simple: desencadena acciones en el mundo real que pueden tener consecuencias significativas. Esta lección explora cómo usar MCP de manera responsable aplicando hábitos clave de seguridad: **consentimiento explícito**, **mínimos privilegios** y **desconfianza hacia servidores desconocidos**.

## Cuándo Usar MCP

Antes de profundizar en la seguridad, pregúntate: ¿es MCP la opción adecuada aquí?

- Usa MCP cuando quieras que una capacidad se reutilice en múltiples agentes o aplicaciones.
- Usa MCP cuando la capacidad esté conectada a través de una red o mantenida independientemente del agente.
- Para funciones simples, de un solo agente y dentro de la aplicación, llamar funciones directamente suele ser suficiente.
- Si no se necesita un sistema externo, evita añadir complejidad innecesaria.

## Hábito de Seguridad 1: Consentimiento Explícito

Cada llamada a una herramienta es una acción real: eliminar archivos, cobrar tarjetas, enviar correos. El anfitrión debe siempre pedir al usuario **consentimiento explícito** antes de ejecutar una herramienta, mostrando la operación exacta y sus parámetros.

**Ejemplo:**

> Un chatbot de soporte quiere ejecutar `delete_customer_record` con `{id: 12345}`.
>
> El anfitrión debe preguntar:
>
> "¿Estás seguro de que quieres eliminar el registro del cliente #12345?"

Esto asegura que los usuarios aprueben la operación real, no solo una intención vaga.

## Hábito de Seguridad 2: Mínimos Privilegios

Limita los permisos de cada servidor estrictamente a lo que necesita. Esto minimiza el daño potencial si algo sale mal.

- Si tu agente de análisis solo lee datos, configura la conexión MCP del servidor con credenciales de **solo lectura**.
- Desactiva cualquier herramienta de escritura o administración que no sea necesaria.
- Mantén cada servidor enfocado en una sola responsabilidad para reducir su radio de impacto.

## Hábito de Seguridad 3: Desconfianza hacia Servidores Desconocidos

Nunca confíes ciegamente en servidores que no conoces.

- Usa **introspección** para listar todas las herramientas que un servidor expone.
- Revisa cuidadosamente los nombres, descripciones y esquemas de entrada de las herramientas.
- Evita conectarte a servidores de fuentes no confiables o con descripciones ambiguas de herramientas.

### Ejemplo: Introspección y Filtrado de Herramientas

```js
// El cliente introspecta las herramientas del servidor
const tools = await serverClient.discoverTools();

// Filtra herramientas sospechosas
const safeTools = tools.filter(tool => {
  return tool.description && !tool.name.includes('dangerous') && tool.inputSchema;
});

console.log('Herramientas seguras disponibles:', safeTools.map(t => t.name));
```

Esta práctica ayuda a prevenir usos accidentales o maliciosos.

## Recordatorio sobre Seguridad en el Transporte

Recuerda, la elección del transporte afecta la seguridad:

- Los servidores **HTTP transmitibles** son remotos y requieren autenticación y autorización.
- Los servidores **stdio** se ejecutan localmente pero aún requieren diálogos de consentimiento explícito ya que operan con los privilegios de tu máquina.

Cuando el consentimiento explícito, los mínimos privilegios y una sana desconfianza hacia servidores desconocidos están integrados en el diseño de tu cliente y anfitrión en lugar de añadirse después, el poder de MCP para actuar en el mundo real permanece firmemente bajo el control del usuario.