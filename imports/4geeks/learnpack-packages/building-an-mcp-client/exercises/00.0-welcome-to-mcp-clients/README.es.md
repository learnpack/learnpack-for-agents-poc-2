# 00.0 Bienvenido a los Clientes MCP

Entender el **cliente MCP** es tu primer paso hacia un mundo donde los componentes de software se comunican sin problemas para realizar tareas poderosas. El cliente MCP actúa como el puente esencial que conecta un **host** o un agente inteligente con un servidor MCP, permitiendo que el host utilice las herramientas y capacidades del servidor detrás de escena.

## ¿Qué es un Cliente MCP?

Imagina que tienes una caja de herramientas (el servidor MCP) llena de herramientas especializadas, pero necesitas a alguien que elija la herramienta correcta y la use por ti. El cliente MCP es ese ayudante: sabe cómo comunicarse con la caja de herramientas, descubrir qué herramientas están disponibles y usarlas de manera segura y efectiva.

![GENERANDO: Ilustración conceptual que muestra al cliente MCP como un puente entre la aplicación host y el servidor MCP, con flechas que indican el flujo de comunicación. El host está representado como una computadora a la izquierda, el cliente MCP como un puente en el centro, y el servidor MCP como una caja de herramientas a la derecha. La ilustración usa colores amigables y etiquetas claras para enfatizar el papel del cliente en conectar y habilitar el uso de herramientas.](/.learn/assets/hzzlj1jj28p)

Este puente es la base sobre la que se construye el resto del curso, por lo que ayuda imaginar al cliente situado firmemente entre el host y el servidor.

## ¿Por qué es Importante el Cliente MCP?

- **Puente de Comunicación:** El cliente habla el protocolo MCP, por lo que el host no tiene que manejar detalles complejos de comunicación.
- **Habilitando Aplicaciones:** Ya sea un asistente de codificación que edita tus archivos, una aplicación de chat que gestiona tickets de clientes, o un agente inteligente que orquesta múltiples servicios, el cliente hace posibles estas interacciones.
- **Seguridad y Control:** El cliente asegura que el uso de herramientas sea explícito y seguro, protegiendo tanto al host como al usuario.

## Ejemplos en el Mundo Real

- Un asistente de IDE se conecta a un servidor MCP local para leer y escribir archivos de proyecto, ayudándote a programar de manera más inteligente.
- Una aplicación de chat se conecta a un servidor MCP remoto para crear tickets de soporte o consultar pedidos sin problemas.
- Un agente inteligente se conecta a múltiples servidores — como bases de datos, calendarios y búsquedas web — coordinando tareas complejas sin esfuerzo.

## Lo que Aprenderás en Este Curso

Al final de este curso, podrás:

- Entender las responsabilidades de un cliente MCP.
- Descubrir y llamar a las herramientas del servidor de forma segura.
- Construir un cliente MCP funcional en TypeScript usando el SDK oficial.
- Conectar tu cliente a un servidor, listar las herramientas disponibles, llamar a una herramienta y manejar los resultados.

En las secciones siguientes, seguirás cómo un cliente se conecta a un servidor, descubre las herramientas que ofrece y las llama, para luego construir un cliente funcional propio en TypeScript.