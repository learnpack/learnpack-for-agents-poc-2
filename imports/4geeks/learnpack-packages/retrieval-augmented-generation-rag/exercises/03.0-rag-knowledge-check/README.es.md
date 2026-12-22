---
readingTime:
  minutes: 1.16
  words: 289
fkglResult: 11.3
---

# 03.0 Verificación de Conocimientos sobre RAG

Selecciona la respuesta correcta para cada pregunta.

1. ¿Qué limitación estructural de los LLMs resuelve principalmente RAG?

   - [ ] No pueden procesar consultas en múltiples idiomas
   - [ ] Requieren ajuste fino para cada nueva tarea
   - [x] No pueden acceder a información creada después de su fecha límite de entrenamiento
   - [ ] Son demasiado lentos para uso en producción en tiempo real

2. ¿Cuál es la secuencia correcta de etapas en la canalización RAG?

   - [ ] Aumentar, Recuperar, Generar
   - [ ] Generar, Aumentar, Recuperar
   - [ ] Recuperar, Generar, Aumentar
   - [x] Recuperar, Aumentar, Generar

3. ¿Qué debe indicar el prompt del sistema de un sistema RAG al LLM cuando el contexto recuperado no responde a la consulta?

   - [ ] Generar la respuesta más plausible a partir de los datos de entrenamiento
   - [x] Decir "No sé" en lugar de alucinar
   - [ ] Devolver todos los fragmentos recuperados textualmente al usuario
   - [ ] Volver a ejecutar la recuperación con una consulta más amplia

4. ¿Qué es el envenenamiento de datos en un sistema RAG?

   - [ ] Subir documentos duplicados a la base de conocimiento
   - [ ] Usar fragmentos que exceden el límite de la ventana de contexto
   - [x] Inyectar contenido malicioso en la base de conocimiento para manipular las respuestas del modelo
   - [ ] Olvidar aplicar un umbral de similitud durante la recuperación

5. ¿Por qué debe mantenerse bajo y enfocado el número de fragmentos recuperados?

   - [ ] Para reducir el costo del almacenamiento en la base de datos vectorial
   - [ ] Para mantenerse dentro del límite de entrada del modelo de incrustación
   - [x] Para evitar el problema de "perderse en el medio" donde el contenido relevante queda enterrado
   - [ ] Para evitar activar el umbral de similitud

6. ¿Qué hace el reordenamiento en una canalización RAG?

   - [ ] Convierte la consulta del usuario en una incrustación vectorial
   - [ ] Elimina documentos obsoletos de la base de conocimiento
   - [ ] Divide documentos en fragmentos más pequeños antes de indexar
   - [x] Puntúa los fragmentos recuperados una segunda vez para mostrar los resultados más relevantes

[Pregunta a Rigo sobre este tema](https://4geeks.com/ask?query=retrieval-augmented-generation-rag)