# 00.0 Bienvenido a RAG

Imagina un asistente de IA que responde con confianza a tus preguntas, pero que a veces se equivoca porque solo sabe lo que fue entrenado, lo cual puede estar desactualizado o incompleto. Este es el problema central que Retrieval-Augmented Generation (RAG) fue diseñado para resolver.

![GENERANDO: Ilustración conceptual que muestra un puente que conecta un libro estático etiquetado como "Datos de Entrenamiento" en un lado y una base de datos dinámica y luminosa etiquetada como "Conocimiento en Tiempo Real" en el otro, simbolizando cómo RAG conecta el conocimiento estático de los LLM con información actualizada](/.learn/assets/e9wvauvk01s)

## El Problema de la Brecha de Conocimiento

Los Modelos de Lenguaje Grandes (LLM) como GPT se entrenan con grandes cantidades de datos, pero estos datos son estáticos y tienen una fecha límite. No pueden acceder a información nueva que aparezca después de su entrenamiento, ni pueden ver datos privados o propietarios que no se incluyeron en su conjunto de entrenamiento.

### Ejemplos Reales de la Brecha de Conocimiento

- **Salud:** Un asistente de IA en un hospital responde preguntas sobre interacciones de medicamentos usando guías desactualizadas revisadas hace seis meses.
- **Atención al Cliente:** Un bot de soporte técnico inventa respuestas sobre una función de producto que se lanzó el trimestre pasado porque nunca estuvo en los datos de entrenamiento.
- **Legal:** El asistente de IA de un bufete de abogados cita precedentes incorrectos porque los archivos reales del caso se almacenan de forma privada y nunca los vio el modelo.

## Qué Hace RAG

RAG cierra esta brecha de conocimiento recuperando información relevante y actualizada en el momento de la consulta y proporcionándola como contexto al modelo de lenguaje. Esto significa que la IA puede generar respuestas basadas en los datos más recientes sin necesidad de un costoso reentrenamiento.

Al final de este curso, podrás:

- Entender las limitaciones de los LLM tradicionales y por qué RAG es necesario.
- Explicar la cadena de procesos de RAG: Recuperar, Aumentar, Generar.
- Aplicar las mejores prácticas para construir sistemas RAG confiables.
- Identificar modos comunes de falla y cómo mitigar riesgos como el envenenamiento de datos.

Este conocimiento forma la base que necesitas para diseñar sistemas de IA que se mantengan precisos, actuales y confiables.