# 01.1 Clientes y Servidores

Comprender los roles del **host**, **cliente** y **servidor** es esencial para entender cómo MCP permite una integración fluida entre agentes y capacidades externas.

## Los Tres Participantes

- **Host**: Esta es la aplicación con la que el usuario interactúa, como un IDE como Visual Studio Code o una aplicación asistente de escritorio. El host contiene el agente y gestiona la experiencia del usuario.

- **Cliente**: Un conector dentro del host que habla MCP. Cada cliente mantiene una conexión uno a uno con un servidor. El cliente actúa como el puente entre el agente del host y el servidor externo.

- **Servidor**: Un programa externo que expone capacidades como herramientas, recursos o indicaciones. El cliente siempre inicia la conexión, y el servidor responde principalmente a las solicitudes que recibe.

Imagina el **host** como una laptop, cada **cliente** como un puerto USB, y cada **servidor** como un dispositivo conectado a esos puertos. La laptop consume lo que cada dispositivo ofrece, y múltiples dispositivos pueden estar conectados a la vez sin conflicto.

![GENERANDO: Ilustración conceptual de la arquitectura MCP: una laptop etiquetada como 'Host' que contiene múltiples puertos USB etiquetados como 'Clientes', cada uno conectado a diferentes dispositivos etiquetados como 'Servidores' que representan servidores de sistema de archivos, GitHub y sistema de tickets. Flechas muestran el flujo de datos desde la laptop a través de los clientes hacia los servidores, ilustrando consumo unidireccional e integración modular. La ilustración usa colores amigables y etiquetas claras para hacer el concepto abstracto tangible y accesible.](/.learn/assets/zk42ggu8e8r)

Esta imagen captura la forma de toda configuración MCP: un host coordinando muchas conexiones enfocadas e independientes.

## Dirección de la Interacción

El cliente siempre inicia la conexión, y en el caso típico el host (a través de su cliente) consume lo que el servidor expone. El servidor responde principalmente a las solicitudes que recibe, aunque el protocolo también le permite enviar ciertas solicitudes y notificaciones de vuelta al cliente cuando una capacidad lo requiere. Debido a que el cliente posee la conexión, las responsabilidades y los límites de seguridad permanecen claros.

## Ejemplos del Mundo Real

- Una aplicación bancaria móvil (host) que ejecuta un cliente conectado a un servidor de pasarela de pagos, permitiendo procesamiento seguro de transacciones y gestión de cuentas.

- Una aplicación de hogar inteligente (host) que ejecuta un cliente conectado a un servidor de control de iluminación, permitiendo a los usuarios ajustar configuraciones de iluminación remotamente y automatizar horarios.

## Por Qué Esto Importa

Esta arquitectura permite integraciones modulares y reutilizables. Un host puede aprovechar muchos servidores, cada uno enfocado en una responsabilidad específica, sin cableados cruzados complejos. Lograr esta forma correcta es lo que mantiene cada conexión simple incluso cuando un solo host crece para coordinar docenas de servidores.