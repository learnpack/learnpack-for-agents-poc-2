# 02.1 Conectando a un Servidor

Tienes un servidor MCP local que expone una herramienta simple llamada `add`, y ahora escribirás el cliente que lo maneja de principio a fin: conectando, descubriendo lo que ofrece, llamando a la herramienta y mostrando el resultado.

**Tu tarea:** completa el cliente en `client.ts` para que ejecute todo el flujo de conexión, descubrimiento, llamada y retorno contra el servidor local.

- Trabaja en `client.ts`.
- Crea un `Client` y conéctate al servidor MCP local mediante un **transporte stdio**.
- Lista las herramientas del servidor.
- Llama a una herramienta (por ejemplo, `add`) con argumentos.
- Imprime el resultado en texto que devuelve la herramienta.
- Cierra la conexión cuando termines.

**Resultado esperado:** al ejecutar el archivo se conecta al servidor, lista sus herramientas e imprime el resultado de la herramienta, como la suma que devuelve la herramienta `add`.