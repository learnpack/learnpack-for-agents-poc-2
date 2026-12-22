# 01.0 Qué hace un cliente MCP

Comprender el **cliente MCP** es esencial para entender cómo las aplicaciones interactúan con los servidores detrás de escena. El cliente actúa como el puente vital que gestiona las conexiones, descubre las capacidades del servidor y llama de forma segura a las herramientas para dar vida a la funcionalidad.

## La relación entre Host, Cliente y Servidor

En el ecosistema MCP, tres roles trabajan juntos:

- **Host:** Posee el modelo y la conversación. Es la aplicación o agente que desea usar capacidades externas.
- **Cliente:** Habla el protocolo MCP y conecta el host con exactamente un servidor. Maneja los detalles de comunicación para que el host no tenga que hacerlo.
- **Servidor:** Expone herramientas y capacidades que el cliente puede descubrir y llamar.

Normalmente, un host tiene múltiples clientes si necesita interactuar con varios servidores. Cada cliente gestiona una conexión de servidor, manteniendo el sistema modular y manejable.

## Responsabilidades principales de un cliente MCP

Durante una sesión, el cliente realiza una secuencia clara de tareas:

1. **Conectar:** Establecer una conexión con el servidor a través de un transporte elegido (por ejemplo, stdio para servidores locales, HTTP para remotos).
2. **Descubrir:** Solicitar y recibir la lista de herramientas que el servidor ofrece, incluyendo el nombre de cada herramienta, descripción y esquema de entrada.
3. **Llamar:** Invocar una herramienta específica por nombre con los argumentos apropiados, según lo decida el host/modelo.
4. **Devolver:** Recibir el resultado de la herramienta y pasarlo de vuelta al host para su uso posterior en la conversación.

Este ciclo **conectar → descubrir → llamar → devolver** es el latido del cliente MCP.

## Por qué esta separación es importante

Al aislar la comunicación del protocolo dentro del cliente, el host y el modelo permanecen protegidos de los detalles de bajo nivel. Este diseño permite que el host agregue nuevos servidores simplemente creando nuevos clientes sin cambiar la lógica del modelo.

## Ejemplos del mundo real

- Un **asistente IDE** (host) tiene clientes separados para un servidor de sistema de archivos, un servidor git y un servidor de terminal, cada uno gestionando su propia conexión y herramientas.
- Un **backend de aplicación de chat** (host) usa un solo cliente para conectarse a un servidor MCP HTTP remoto que proporciona herramientas de soporte al cliente como "crear ticket" o "consultar pedido".
- Un **agente inteligente** se conecta a múltiples servidores simultáneamente (búsqueda, base de datos, calendario), orquestando llamadas entre ellos a través de clientes individuales.

En todos estos casos, el cliente es la pieza que convierte una conexión de servidor cruda en capacidades seguras y utilizables mientras el host se mantiene enfocado en el modelo y la conversación.