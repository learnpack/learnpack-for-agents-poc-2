# 01.1 Herramientas, Recursos y Prompts

Comprender las tres primitivas principales de MCP es esencial para diseñar servidores seguros y efectivos. Cada primitiva cumple un propósito distinto y conlleva diferentes implicaciones de seguridad. Exploremos **herramientas**, **recursos** y **prompts** desde la perspectiva del autor.

## Las Tres Primitivas de MCP

Las tres primitivas difieren en lo que permiten hacer a un agente y en el nivel de riesgo que cada una conlleva, como destaca la ilustración a continuación.

![GENERANDO: Ilustración conceptual que muestra tres primitivas distintas de MCP: una "Herramienta" representada por un ícono de engranaje que simboliza acción y ejecución, un "Recurso" representado como un ícono de documento bloqueado que representa acceso seguro y de solo lectura a datos, y un "Prompt" mostrado como un ícono de burbuja de diálogo que indica plantillas de instrucciones reutilizables. La ilustración usa codificación de colores para diferenciar cada primitiva e incluye anotaciones que explican sus roles e implicaciones de seguridad, ayudando a los aprendices a comprender visualmente las diferencias y su importancia en el diseño de servidores MCP.](/.learn/assets/hkpqz4txiyq)

### 1. Herramientas: Acciones con Efectos

- **Definición:** Las herramientas son capacidades que realizan acciones cuando se invocan. Ejecutan código que puede cambiar el estado o producir efectos secundarios.
- **Ejemplos:** Crear un ticket de soporte, ejecutar una consulta en la base de datos o escribir un archivo.
- **Consideración de Seguridad:** Debido a que las herramientas ejecutan código, conllevan el mayor riesgo. Invocar una herramienta puede alterar datos o el estado del sistema, por lo que requieren una estricta validación de entrada y medidas de seguridad.

### 2. Recursos: Datos de Solo Lectura

- **Definición:** Los recursos proporcionan acceso de solo lectura a datos direccionados por un URI. Son de solo lectura y no producen efectos secundarios, por lo que leer uno nunca cambia nada en tu sistema.
- **Ejemplos:** Obtener el informe de ventas de ayer, leer un archivo de configuración o acceder a un documento de referencia.
- **Consideración de Seguridad:** Los recursos son inherentemente más seguros que las herramientas ya que solo exponen datos sin cambiar nada. Prefiere recursos cuando el agente solo necesita leer información.

### 3. Prompts: Plantillas de Instrucciones Reutilizables

- **Definición:** Los prompts son plantillas predefinidas que estandarizan instrucciones o consultas para agentes o usuarios.
- **Ejemplos:** Un prompt para "resumir la conversación" o una plantilla para "generar respuesta al cliente".
- **Consideración de Seguridad:** Los prompts no realizan acciones que cambien el estado ni exponen datos directamente; sus manejadores son funciones ordinarias, pero solo devuelven texto de instrucciones reutilizables, ayudando principalmente a mantener la consistencia en las instrucciones para agentes.

## Elegir la Primitiva Correcta

Seleccionar la primitiva adecuada reduce el riesgo y aclara las capacidades del servidor:

- Usa **recursos** cuando solo se necesite acceso de lectura.
- Usa **herramientas** solo cuando se requiera una acción o cambio de estado.
- Usa **prompts** para estandarizar instrucciones recurrentes.

Esta distinción refleja APIs del mundo real, como las líneas de tiempo de solo lectura de Twitter (recursos) frente a publicar tweets (herramientas).

## Ejemplos FastMCP

```python
# Definiendo un recurso
@mcp.resource("uri://reports/yesterday-sales")
def yesterday_sales() -> dict:
    """Devuelve los datos de ventas de ayer."""
    return {"total": 12345, "currency": "USD"}

# Definiendo una herramienta
@mcp.tool
def create_ticket(subject: str, description: str) -> dict:
    """Crea un ticket de soporte con asunto y descripción."""
    ticket_id = save_ticket_to_db(subject, description)  # función hipotética
    return {"ticket_id": ticket_id, "status": "creado"}

# Definiendo un prompt
@mcp.prompt
def summarize_conversation() -> str:
    """Plantilla para resumir una conversación de soporte al cliente."""
    return "Resume los puntos clave y los próximos pasos de la conversación."
```

Al asignar cada capacidad a la primitiva correcta — acciones a herramientas, lecturas a recursos e instrucciones recurrentes a prompts — mantienes la superficie de mayor riesgo (herramientas) pequeña, minimizas los riesgos de seguridad y haces que tu servidor sea más fácil de mantener.