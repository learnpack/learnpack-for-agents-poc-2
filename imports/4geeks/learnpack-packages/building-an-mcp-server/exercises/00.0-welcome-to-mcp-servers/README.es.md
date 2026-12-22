# 00.0 Bienvenido a los Servidores MCP

Imagina un mundo donde agentes inteligentes pueden interactuar sin problemas con tus sistemas de software, realizando tareas y recuperando información bajo demanda. El **Servidor del Protocolo de Contexto de Modelo (MCP)** es la puerta que hace esto posible. Expone capacidades reales a los agentes, permitiéndoles actuar dentro de límites bien definidos.

## ¿Qué es un Servidor MCP?

Un **servidor MCP** es el lado de la conexión MCP que **proporciona capacidades** a los agentes. Controla lo que un agente puede hacer exponiendo herramientas, recursos y avisos que el agente puede invocar. Piénsalo como una puerta cuidadosamente custodiada: decide quién puede entrar y a qué pueden acceder.

![GENERANDO: Ilustración conceptual de un servidor MCP actuando como una puerta entre agentes inteligentes y capacidades, mostrando agentes de un lado obteniendo herramientas, recursos y avisos del servidor, capacidades yendo al servidor, con límites claros y medidas de seguridad entre el servidor MCP y los agentes para enfatizar el acceso controlado y la seguridad
](/.learn/assets/3wbpt80wxzz)

Esta ilustración muestra al servidor MCP como la autoridad central que expone capacidades a los agentes mientras aplica límites estrictos para mantener tus sistemas seguros.

## ¿Por qué Construir Servidores MCP?

Construir servidores MCP te permite:

- **Exponer funcionalidades poderosas** a agentes inteligentes.
- **Controlar y asegurar** lo que los agentes pueden hacer, protegiendo tus sistemas.
- **Crear servidores enfocados y bien delimitados** que hacen bien una sola cosa.

Este equilibrio entre capacidad y seguridad es crucial. Un servidor descuidado puede convertirse en una vulnerabilidad, mientras que un servidor bien diseñado se convierte en un socio confiable para los agentes.

## Ejemplos en el Mundo Real

- Un **servidor de mesa de soporte** que envuelve un sistema interno de tickets, permitiendo a los agentes crear tickets de soporte.
- Un **servidor de análisis solo lectura** que responde preguntas como "¿Cuántos pedidos se enviaron ayer?"
- Un **servidor de sistema de archivos** limitado a un solo directorio de proyecto, permitiendo a agentes de codificación leer archivos de forma segura.

## Lo que Podrás Hacer

A lo largo de este paquete de aprendizaje, podrás:

- Entender el **rol y las responsabilidades** de un servidor MCP.
- Construir un servidor funcional usando **FastMCP** en Python.
- Definir **herramientas** que los agentes pueden invocar.
- Aprender sobre **recursos** y **avisos** y cuándo usar cada uno.
- Aplicar **mejores prácticas de seguridad** para proteger tu servidor.
- Fortalecer tus herramientas con **medidas de seguridad** para asegurar una operación segura.

El resto de este curso construye un servidor funcional paso a paso, para que puedas exponer capacidades reales a los agentes mientras mantienes control total sobre lo que se les permite hacer.