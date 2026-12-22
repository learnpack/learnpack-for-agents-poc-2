---
readingTime:
  minutes: 1.4
  words: 350
fkglResult: 9.72
---

# 01.0 Qué hace un servidor MCP

Comprender el papel preciso de un servidor MCP es crucial para construir proveedores de capacidades seguros y efectivos. Exploremos qué hace realmente un servidor MCP, cómo organiza sus responsabilidades y cómo se comunica con los agentes.

## El trabajo principal de un servidor MCP

Un **servidor MCP** actúa como un **proveedor de capacidades bien delimitado**. Sus principales responsabilidades son:

- **Anunciar un conjunto de capacidades** que ofrece a los agentes.
- **Ejecutar esas capacidades bajo demanda**, manteniendo el control total sobre lo que se expone y cómo.

Piensa en el servidor como un guardián: decide qué herramientas, recursos o indicaciones puede acceder un agente y aplica límites para mantener las interacciones seguras.

## El contrato de descubrimiento

Los agentes necesitan una forma de saber qué ofrece un servidor antes de poder usarlo. Aquí es donde entra el **contrato de descubrimiento**:

- El agente **pregunta al servidor qué capacidades expone**.
- El servidor responde con una **lista legible por máquina** de capacidades disponibles.
- El agente solo puede invocar capacidades que aparezcan en esta respuesta de descubrimiento.

Este contrato asegura transparencia y seguridad al limitar las acciones del agente a lo que el servidor permite explícitamente.

## Una responsabilidad clara por servidor

Una buena práctica en el diseño de servidores MCP es darle a cada servidor **una responsabilidad clara**. Esto significa:

- Cada servidor debe centrarse en un **único dominio o conjunto de capacidades**.
- Evitar crear un servidor "hace-todo" que exponga múltiples capacidades no relacionadas.

¿Por qué?

- **Superficie de ataque más pequeña:** Menos código y menos capacidades reducen riesgos de seguridad.
- **Permisos claros:** Más fácil aplicar el principio de menor privilegio y límites.
- **Mantenimiento más sencillo:** Más fácil actualizar, reemplazar o escalar servidores individuales.

### Ejemplos

- Un **servidor de tickets** que solo expone herramientas para crear y gestionar tickets de soporte.
- Un **servidor de análisis de base de datos** que solo expone consultas de solo lectura sobre datos de ventas.
- Un **servidor de sistema de archivos** limitado a un directorio de proyecto para acceso seguro a archivos.

Dividir responsabilidades así ayuda a mantener tu sistema seguro y manejable.

En conjunto, estas ideas describen un servidor que posee sus capacidades, las anuncia honestamente a través del contrato de descubrimiento y se mantiene lo suficientemente específico para que cada interacción con el agente sea fácil de entender y segura.