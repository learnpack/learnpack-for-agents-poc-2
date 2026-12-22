---
readingTime:
  minutes: 1.52
  words: 381
fkglResult: 9.54
---

# 01.1 Descubriendo y Llamando Herramientas

Entender cómo un cliente MCP descubre las herramientas que un servidor ofrece y las llama de forma segura es crucial para construir aplicaciones seguras y efectivas. Esta lección profundiza en las fases de **descubrimiento** y **llamada** del ciclo principal del cliente, destacando la importancia del consentimiento explícito y el principio de menor privilegio.

---

## Descubriendo Herramientas

Una vez conectado, el cliente solicita al servidor una lista de herramientas disponibles. Cada herramienta incluye:

- **Nombre:** El identificador usado para llamar a la herramienta.
- **Descripción:** Una explicación legible para humanos de lo que hace la herramienta.
- **Esquema de Entrada:** Un esquema JSON que describe los argumentos que la herramienta acepta.

Esta información ayuda al cliente y al anfitrión a decidir qué herramienta se ajusta a una tarea y cómo preparar los argumentos.

![GENERANDO: Ilustración conceptual que muestra un cliente MCP descubriendo herramientas de un servidor, mostrando nombres de herramientas, descripciones y esquemas de entrada al usuario, luego solicitando consentimiento explícito antes de llamar a una herramienta seleccionada con argumentos, destacando la mentalidad de seguridad de menor privilegio y aprobación del usuario](/.learn/assets/oohcpootvh)

Con esos detalles de la herramienta en mano, el cliente puede imprimirlos para que un humano vea exactamente lo que el servidor expone.

### Ejemplo: Listando Herramientas

```typescript
async function discoverTools(client) {
  const { tools } = await client.listTools();
  for (const tool of tools) {
    console.log(`Herramienta: ${tool.name}`);
    console.log(`Descripción: ${tool.description}`);
    console.log('Esquema de Entrada:', JSON.stringify(tool.inputSchema, null, 2));
  }
  return tools;
}
```

Esta función obtiene e imprime los detalles de cada herramienta, ayudando a los usuarios a entender qué capacidades expone el servidor.

---

## Llamando Herramientas con Seguridad

Llamar a una herramienta ejecuta código real en el servidor, lo que puede tener efectos secundarios como escribir archivos o enviar solicitudes. Por lo tanto, el cliente debe:

- **Pedir consentimiento explícito al usuario** antes de llamar a una herramienta, mostrando el nombre de la herramienta y los argumentos.
- **Aplicar el principio de menor privilegio** llamando solo a las herramientas necesarias para la tarea.
- **Nunca confiar ciegamente** en las descripciones de herramientas de servidores desconocidos o no confiables.

### Ejemplo: Llamando una Herramienta con Consentimiento

```typescript
async function callToolWithConsent(client, toolName, args) {
  // Solicitar consentimiento del usuario
  const consent = await getUserConsent(toolName, args); // Implementar prompt UI
  if (!consent) {
    console.log('Usuario negó el consentimiento. Abortando llamada.');
    return null;
  }

  // Validar argumentos contra el esquema de entrada de la herramienta (simplificado aquí)
  if (!validateArgs(toolName, args)) {
    throw new Error('Los argumentos no coinciden con el esquema de entrada de la herramienta');
  }

  // Llamar a la herramienta
  const result = await client.callTool({ name: toolName, arguments: args });

  // Mostrar contenido del resultado
  for (const block of result.content) {
    if (block.type === 'text') {
      console.log(block.text);
    }
  }
  return result;
}
```

Este patrón asegura la seguridad involucrando al usuario y validando las entradas antes de ejecutar operaciones potencialmente impactantes.

---

## Escenario Práctico

Imagina un asistente de IDE que quiere escribir un archivo. Descubre una herramienta llamada `write_file` con entradas para `path` y `content`. Antes de llamarla, el asistente pregunta al usuario:

> "¿Quieres ejecutar 'write_file' con path='/src/app.js' y content='...' ?"

Solo si el usuario está de acuerdo, el cliente procede, protegiendo contra acciones no intencionadas.

Al combinar el descubrimiento con una disciplina de llamada segura, aseguras que tu cliente MCP actúe responsable y efectivamente, conectando anfitriones y servidores con confianza y claridad.