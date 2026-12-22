# 03.0 Seguridad del Servidor

Construir un servidor MCP seguro no se trata solo de escribir código; se trata de tomar decisiones reflexivas que protejan tu sistema y a sus usuarios. En esta lección, exploraremos por qué **se recomienda encarecidamente la autenticación**, cómo aplicar el **principio de menor privilegio** y qué **medidas de protección del lado del servidor** deberías implementar para mantener tu servidor MCP seguro.

## Por qué la Autenticación es Importante

Un servidor MCP expone capacidades reales que ejecutan código en tu host. La especificación MCP dice que los servidores **DEBERÍAN** autenticar a sus llamadores: la autenticación es una buena práctica sólida más que un requisito estricto del protocolo, pero omitirla en un servidor en red es realmente peligroso. Considera esto:

- Un servidor MCP que funciona sobre HTTP sin autenticación es una **puerta abierta** para cualquiera en la red — un servidor remoto no autenticado es una vulnerabilidad real y explotable.
- Los servidores locales que usan stdio están limitados a un solo proceso padre, por lo que el riesgo es menor; pero en el momento en que un servidor está expuesto remotamente, autenticar a los llamadores debe considerarse esencial.

## Aplicando el Menor Privilegio

El principio de menor privilegio significa dar a cada herramienta y usuario solo los permisos que absolutamente necesitan. Esto reduce la superficie de ataque y limita el daño potencial.

Ejemplos:

- Una herramienta de sistema de archivos debería estar limitada a un **único directorio**, no a todo el disco.
- Una herramienta de base de datos debería tener acceso **solo de lectura** si nunca necesita escribir.

Al restringir las capacidades, haces tu servidor más seguro y fácil de administrar.

## Autenticando Servidores Remotos

Cuando tu servidor es accesible por HTTP, *cómo* autentica a los llamadores importa tanto como si lo hace. Para servidores remotos, la especificación MCP apunta a **OAuth 2.1**, usando la extensión **PKCE** (Proof Key for Code Exchange) para que el flujo de autorización no pueda ser secuestrado — incluso para clientes que no pueden mantener un secreto de forma segura.

OAuth también plantea una cuestión más sutil: un token emitido para un servidor no debería funcionar en otro. Para eso están los **Indicadores de Recursos (RFC 8707)**. El cliente nombra el servidor exacto para el que está destinado un token, y el servidor de autorización vincula el token a ese servidor. Esto previene que un servidor malicioso o comprometido tome un token destinado a otro servidor y lo reutilice para suplantar al usuario en otro lugar.

No necesitas implementar todo esto manualmente hoy, pero saber que la autenticación remota MCP significa OAuth 2.1 con PKCE y tokens vinculados a la audiencia te dice qué debería significar realmente "autenticado" para un servidor en producción.

## Medidas de Protección del Lado del Servidor

Para fortalecer tu servidor MCP, considera estas medidas:

- **Autenticación:** Verifica quién está llamando a tu servidor.
- **Verificación de Permisos:** Confirma que el llamador está autorizado para realizar la acción solicitada.
- **Validación de Entradas:** Asegura que las entradas estén bien formadas y sean seguras.
- **Validación de Contexto:** Revisa no solo la forma de la entrada sino también los derechos del llamador.
- **Limitación de Tasa:** Previene el abuso de llamadas costosas o a APIs externas.
- **Chequeos de Salud y Estrategias de Despliegue:** Para servidores en producción, implementa endpoints de preparación y salud, y despliegues sin tiempo de inactividad.

## Ejemplos del Mundo Real

- Un servidor interno de sistema de archivos dejado accidentalmente abierto en la red de la oficina permitió que cualquier máquina leyera archivos.
- Una herramienta de base de datos con acceso de escritura fue comprometida, causando pérdida de datos.
- Limitar la tasa de una herramienta API de traducción previno costos descontrolados por bucles infinitos.

La seguridad es un proceso continuo: autenticando a los llamadores en servidores en red, limitando cada capacidad al menor privilegio necesario y validando tanto la entrada como el contexto antes de actuar, construyes un servidor que se mantiene confiable a medida que crece.