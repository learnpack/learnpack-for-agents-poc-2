---
readingTime:
  minutes: 1.22
  words: 305
fkglResult: 8.35
---

# 01.0 Qué es MCP

Entender el **Protocolo de Contexto del Modelo (MCP)** es clave para desbloquear una forma escalable y reutilizable de conectar agentes inteligentes con capacidades externas.

## ¿Qué es MCP?

MCP es un **protocolo abierto y agnóstico al modelo** que define un lenguaje estándar para la comunicación entre un host agente y servidores externos que exponen herramientas, datos y prompts. Está diseñado para resolver el desafío de integración permitiendo que cualquier agente compatible use cualquier servidor compatible sin código personalizado de unión.

Piensa en MCP como el adaptador universal que permite que diferentes agentes se conecten sin problemas a varias herramientas.

## ¿Cómo se relaciona MCP con la llamada a funciones?

Ya sabes cómo la llamada a funciones permite que un agente decida cuándo invocar una herramienta dentro de una sola aplicación. MCP **extiende** este concepto estandarizando cómo se describen, descubren y acceden estas herramientas a través de múltiples aplicaciones y agentes.

- MCP **no reemplaza** la llamada a funciones; la complementa.
- El agente aún decide **cuándo** llamar a una herramienta.
- MCP estandariza **cómo** se expone y se accede a la herramienta.

## ¿Por qué usar MCP?

El mayor beneficio de MCP es la **reutilización**:

- Escribe una integración una vez (por ejemplo, un servidor de GitHub).
- Úsala con cualquier host compatible con MCP, como un asistente de escritorio, un IDE o un agente personalizado.
- No es necesario reescribir código de unión para cada nuevo par agente-herramienta.

Esto transforma el complejo problema de integración M×N en un problema más simple M+N.

## Ejemplos en el mundo real

- Un servidor MCP de soporte al cliente usado por múltiples chatbots para proporcionar información de producto consistente y actualizada.
- Un servidor MCP de datos financieros que varios agentes de trading consultan para acceder a datos de mercado en tiempo real sin construir adaptadores individuales.
- Conectar el Agente de Codificación a GitHub con MCP para gestionar repositorios, permitiendo la creación, actualización y seguimiento de incidencias de repositorios sin problemas a través de diferentes herramientas de desarrollo.

Al estandarizar cómo se exponen, descubren y acceden las herramientas, MCP convierte integraciones puntuales en un vocabulario compartido que cualquier agente compatible puede hablar — lo que hace que el mismo servidor sea útil para un asistente de escritorio, un IDE y un agente personalizado por igual.