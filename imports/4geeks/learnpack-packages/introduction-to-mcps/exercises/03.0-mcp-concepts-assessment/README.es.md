---
readingTime:
  minutes: 1.43
  words: 357
fkglResult: 8.5
---

# 03.0 Evaluación de Conceptos MCP

Selecciona la respuesta correcta para cada pregunta.

1. ¿Qué problema principal está diseñado para resolver el Protocolo de Contexto de Modelo?

   - [ ] Hace que los modelos de lenguaje generen código más rápido
   - [x] Reemplaza las integraciones escritas a mano y únicas entre cada agente y cada herramienta con un estándar compartido único
   - [ ] Elimina la necesidad de que un agente decida cuándo llamar a una herramienta
   - [ ] Almacena la memoria a largo plazo de un agente

2. ¿Cómo se relaciona MCP con la llamada a funciones que ya conoces?

   - [ ] Reemplaza completamente la llamada a funciones
   - [ ] Es una técnica más antigua que la llamada a funciones hizo obsoleta
   - [x] Extiende la llamada a funciones estandarizando cómo se exponen, descubren y acceden las herramientas a través de aplicaciones
   - [ ] Solo funciona con modelos que no pueden hacer llamadas a funciones

3. En una configuración MCP, ¿cuál afirmación sobre los roles es correcta?

   - [x] El host, a través de un cliente, consume las capacidades que un servidor expone
   - [ ] El servidor accede al host para ejecutar el agente
   - [ ] Un solo cliente se conecta a muchos servidores a la vez sobre una conexión
   - [ ] El servidor decide cuándo invocar al agente

4. ¿Qué trío nombra correctamente las tres primitivas principales que un servidor puede exponer?

   - [ ] Clientes, Hosts, Transportes
   - [ ] Solicitudes, Respuestas, Errores
   - [x] Herramientas, Recursos, Prompts
   - [ ] Funciones, Variables, Esquemas

5. Una capacidad debe ejecutarse en una máquina remota compartida y ser accesible por los agentes de muchos usuarios a la vez. ¿Qué transporte encaja y qué requiere?

   - [ ] stdio, y no requiere autenticación
   - [ ] stdio, porque soporta múltiples clientes remotos
   - [x] HTTP transmitible, y debido a que es accesible a través de la red requiere autenticación
   - [ ] HTTP transmitible, y nunca necesita autenticación

6. Tu agente está a punto de ejecutar una herramienta que elimina un registro de cliente. ¿Qué práctica refleja el uso responsable de MCP?

   - [ ] Ejecutarlo silenciosamente para que el flujo de trabajo sea rápido
   - [ ] Confiar en la descripción de la herramienta porque el servidor dijo que es segura
   - [x] Hacer que el host pida consentimiento explícito mostrando los argumentos reales, y solo otorgar al servidor los privilegios que su trabajo necesita
   - [ ] Dar al servidor acceso administrativo completo para que nunca falle por permisos

[Pregunta a Rigo para ayuda con conceptos MCP](https://4geeks.com/ask?query=mcp-concepts-assessment-help)