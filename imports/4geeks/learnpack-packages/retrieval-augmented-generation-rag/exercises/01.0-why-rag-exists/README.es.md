# 01.0 Por qué existe RAG

Los Modelos de Lenguaje Grandes (LLMs) como GPT son poderosos pero enfrentan dos **limitaciones estructurales** clave que afectan su utilidad en aplicaciones del mundo real:

## 1. Corte de Entrenamiento
Los LLMs se entrenan con datos recopilados hasta un cierto punto en el tiempo. Esto significa que **no pueden acceder a información creada o actualizada después de la fecha de corte de su entrenamiento**. Por ejemplo, un modelo entrenado en 2022 no conocerá eventos o lanzamientos de productos en 2023.

## 2. Alucinación
Cuando están inseguros o carecen de información relevante, los LLMs a veces generan respuestas que suenan plausibles pero que son **incorrectas o fabricadas**. Este fenómeno se llama **alucinación** y puede engañar a los usuarios si no se maneja adecuadamente.

## Por qué el ajuste fino no siempre es la solución
El ajuste fino implica reentrenar el modelo con datos nuevos para actualizar su conocimiento. Sin embargo, este enfoque tiene desventajas:

- **Costoso y lento:** Cada actualización requiere recursos computacionales significativos y tiempo.
- **Comportamiento vs. hechos:** El ajuste fino ajusta el comportamiento del modelo pero no garantiza actualizaciones factuales precisas.
- **No es práctico para conocimientos dinámicos o privados:** Las actualizaciones frecuentes o datos propietarios son difíciles de incorporar eficientemente.

## ¿Qué es RAG?
**Generación Aumentada por Recuperación (RAG)** es una técnica que **recupera documentos relevantes en el momento de la consulta e los inserta en el prompt**, permitiendo que el LLM genere respuestas basadas en información actualizada y específica.

Esto significa que el modelo no necesita "saber" la respuesta de antemano; razona sobre el contexto proporcionado.

## Por qué RAG funciona
- **Separación de responsabilidades:** El LLM maneja el razonamiento, mientras que una base de datos externa almacena el conocimiento.
- **Actualizaciones dinámicas:** La base de conocimiento puede actualizarse independientemente sin reentrenar el modelo.
- **Generación fundamentada:** Las respuestas se basan en documentos recuperados, reduciendo la alucinación.

## Ejemplos
- Un equipo de atención al cliente actualiza su política de reembolsos trimestralmente. Con el ajuste fino, cada actualización requiere reentrenamiento. Con RAG, basta con actualizar la base de conocimiento y el modelo recupera la política más reciente al instante.

- Un asistente de investigación médica necesita responder preguntas sobre estudios del mes pasado. El ajuste fino requeriría reconstruir el modelo, pero RAG indexa nuevos artículos durante la noche, proporcionando acceso inmediato.

Esta lección te ha proporcionado una comprensión clara de por qué RAG es una solución estratégica a las limitaciones inherentes de los LLMs.