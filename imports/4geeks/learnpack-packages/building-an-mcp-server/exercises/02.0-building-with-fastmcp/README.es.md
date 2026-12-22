---
readingTime:
  minutes: 1.9
  words: 475
fkglResult: 9.82
---

# 02.0 Construyendo con FastMCP

Construir un servidor FastMCP es tu puerta de entrada para exponer capacidades poderosas a los agentes de una manera controlada y bien definida. En esta lección, aprenderás cómo instalar FastMCP, crear una instancia de servidor, definir herramientas con contratos claros y ejecutar tu servidor localmente usando stdio.

## Instalando FastMCP

Antes de comenzar, asegúrate de tener Python instalado. Luego, instala FastMCP usando pip:

```bash
uv add fastmcp
```

Este paquete proporciona las herramientas que necesitas para construir tu servidor MCP rápida y seguramente.

## Creando una Instancia de Servidor

Para crear un servidor, instancias la clase `FastMCP` con un nombre que identifique tu servidor. Este nombre ayuda a los agentes a reconocer el propósito del servidor.

```python
from fastmcp import FastMCP

mcp = FastMCP("Mi Servidor")
```

El diagrama muestra cómo una instancia de servidor nombrada expone una función decorada como una herramienta descubrible y se comunica con un único cliente agente a través de stdio.

## Definiendo una Herramienta

Una herramienta es una capacidad que tu servidor expone y que los agentes pueden invocar para realizar acciones. En FastMCP, definir una herramienta es tan simple como decorar una función Python con `@mcp.tool`.

### ¿Por qué usar pistas de tipo y docstrings?

- **Las pistas de tipo** generan el esquema de entrada de la herramienta, definiendo los tipos de parámetros que el agente debe proporcionar cuando llama a la herramienta.
- **Los docstrings** suministran la descripción de la herramienta y las descripciones por parámetro, indicando al agente para qué sirve la herramienta y qué significa cada argumento.

Aquí tienes un ejemplo de una herramienta simple que suma dos números:

```python
@mcp.tool
def add(a: int, b: int) -> int:
    """Suma dos enteros y devuelve el resultado."""
    return a + b
```

Esta función, decorada como herramienta, se convierte en una capacidad que el agente puede descubrir e invocar.

## Ejecutando el Servidor

Por defecto, ejecutar tu servidor FastMCP usa el transporte stdio, que es ideal para desarrollo local y escenarios con un solo cliente.

```python
if __name__ == "__main__":
    mcp.run()
```

Este comando inicia el servidor, escuchando solicitudes a través de la entrada/salida estándar.

### Cuándo usar el transporte HTTP

Para despliegues remotos o con múltiples clientes, puedes ejecutar el servidor sobre HTTP:

```python
mcp.run(transport="http", host="0.0.0.0", port=8080)
```

Sin embargo, los servidores HTTP son accesibles a través de la red, por lo que requieren autenticación y medidas de seguridad adicionales antes de ser seguros para exponer.

Con estas piezas — una instancia de servidor nombrada, herramientas definidas por pistas de tipo y docstrings, y un transporte elegido según cómo se accede al servidor — puedes construir un servidor MCP funcional que exponga capacidades claras y bien definidas a los agentes.