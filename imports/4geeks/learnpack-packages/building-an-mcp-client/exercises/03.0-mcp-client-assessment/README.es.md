---
readingTime:
  minutes: 1.71
  words: 428
fkglResult: 8.5
---

# 03.0 Evaluación del Cliente MCP

Selecciona la respuesta correcta para cada pregunta.

1. ¿Cuál es el trabajo del cliente MCP en una configuración MCP?

   - [ ] Genera las respuestas del modelo para el host
   - [x] Habla el protocolo MCP y conecta el host a un servidor para que el host pueda usar las herramientas de ese servidor
   - [ ] Almacena las herramientas que un servidor expone
   - [ ] Decide por sí mismo qué herramientas deben existir

2. ¿Cómo encajan los roles de host, cliente y servidor?

   - [ ] El servidor posee el modelo y llama al host para ejecutarlo
   - [ ] Un solo cliente mantiene muchas conexiones de servidor a la vez a través de un canal
   - [x] El host posee el modelo y la conversación, cada cliente lo conecta a exactamente un servidor, y el servidor expone herramientas
   - [ ] El cliente posee el modelo mientras que el host solo almacena herramientas

3. Cuando el cliente descubre las herramientas de un servidor, ¿qué recibe por cada herramienta?

   - [ ] Solo el nombre de la herramienta
   - [x] El nombre de la herramienta, una descripción legible para humanos y un esquema de entrada para sus argumentos
   - [ ] El código fuente completo de la herramienta
   - [ ] Resultados precomputados para cada posible entrada

4. ¿Qué secuencia describe el ciclo principal que un cliente MCP ejecuta durante una sesión?

   - [ ] Llamar a una herramienta, luego conectar, luego listar las herramientas
   - [ ] Compilar, ejecutar y probar el servidor
   - [x] Conectarse al servidor, descubrir sus herramientas, llamar a una herramienta y devolver el resultado al host
   - [ ] Autenticar, encriptar la sesión y cerrar sesión

5. Tu agente está a punto de ejecutar una herramienta que escribe en un archivo. ¿Qué práctica refleja una mentalidad responsable de seguridad del lado del cliente?

   - [ ] Ejecutar la herramienta silenciosamente para que el flujo de trabajo sea rápido
   - [ ] Confiar en la descripción de la herramienta porque un servidor desconocido dijo que es segura
   - [x] Pedir consentimiento explícito al usuario mostrando los argumentos, usar solo las herramientas que la tarea necesita y desconfiar de las descripciones de servidores desconocidos
   - [ ] Conceder al servidor todos los permisos para que una llamada nunca falle

6. Un cliente debe conectarse a un servidor MCP local que se ejecuta como un proceso hijo en la misma máquina. ¿Qué transporte es adecuado y cómo difiere un transporte HTTP?

   - [ ] Transporte HTTP, porque genera un proceso hijo local
   - [x] El transporte stdio, que se comunica con un proceso hijo local a través de la entrada y salida estándar, mientras que un transporte HTTP accede a un servidor a través de la red
   - [ ] El transporte stdio, porque es la única opción para servidores remotos
   - [ ] Cualquiera de los dos, ya que la elección del transporte nunca afecta a servidores locales versus remotos

[Pregunta a Rigo por ayuda con conceptos del cliente MCP](https://4geeks.com/ask?query=mcp-client-assessment-help)