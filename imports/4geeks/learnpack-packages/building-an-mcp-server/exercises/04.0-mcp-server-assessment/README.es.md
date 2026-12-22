---
readingTime:
  minutes: 1.28
  words: 319
fkglResult: 9.74
---

# 04.0 Evaluación del Servidor MCP

Selecciona la respuesta correcta para cada pregunta.

1. Desde la perspectiva del autor, ¿cuál es el trabajo principal de un servidor MCP?

   - [ ] Decidir qué modelo de lenguaje debe usar un agente
   - [x] Exponer un conjunto bien definido de capacidades y ejecutarlas bajo solicitud
   - [ ] Almacenar el historial de conversación del agente
   - [ ] Traducir entre dos agentes diferentes

2. ¿Qué primitiva deberías exponer cuando el agente solo necesita leer datos sin efectos secundarios?

   - [ ] Una herramienta
   - [x] Un recurso
   - [ ] Un prompt
   - [ ] Un transporte

3. ¿Por qué se considera que invocar una herramienta no es ni gratuito ni inocuo?

   - [ ] Porque siempre cuesta dinero
   - [ ] Porque las herramientas son más lentas que los recursos
   - [x] Porque una herramienta ejecuta código real en el host, por lo que puede causar efectos reales
   - [ ] Porque el agente no puede leer el resultado de la herramienta

4. Un servidor FastMCP se inicia con el transporte HTTP y sin autenticación, accesible en la red. ¿Por qué es esta una vulnerabilidad real?

   - [ ] HTTP es más lento que stdio
   - [x] Cualquier cliente que pueda acceder puede invocar todas las herramientas que el servidor expone
   - [ ] Los servidores HTTP no pueden definir recursos
   - [ ] El agente ignorará un servidor no autenticado

5. ¿Qué recomienda el patrón de menor privilegio para una herramienta de sistema de archivos que usará un agente de codificación?

   - [ ] Darle acceso de lectura y escritura a todo el disco para mayor flexibilidad
   - [ ] Deshabilitar la herramienta cuando el agente esté inactivo
   - [x] Limitarla al único directorio que el agente realmente necesita
   - [ ] Permitir que el agente elija sus propios permisos en tiempo de ejecución

6. Más allá de verificar que un argumento esté bien formado, ¿qué significa "validar el contexto, no solo la entrada" para una herramienta?

   - [ ] Registrar cada llamada en un archivo externo
   - [ ] Reintentar la llamada hasta que tenga éxito
   - [x] Verificar quién está solicitando y si tiene permiso antes de actuar
   - [ ] Convertir todas las entradas a cadenas primero

[Pregunta a Rigo para ayuda con la seguridad del servidor MCP](https://4geeks.com/ask?query=explain-mcp-server-security-and-best-practices)