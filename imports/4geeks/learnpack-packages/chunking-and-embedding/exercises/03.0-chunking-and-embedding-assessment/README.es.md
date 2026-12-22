---
readingTime:
  minutes: 1.43
  words: 358
fkglResult: 9.51
---

# 03.0 Evaluación de Chunking y Embedding

Selecciona la respuesta correcta para cada pregunta.

1. ¿Cuál es la principal consecuencia de crear fragmentos de documento demasiado grandes?

   - [ ] El modelo de embedding se negará a procesarlos
   - [ ] Las bases de datos vectoriales no pueden almacenar embeddings con dimensiones altas
   - [x] El embedding promedia demasiadas ideas, haciendo que la recuperación sea semánticamente vaga
   - [ ] Los fragmentos grandes son automáticamente divididos por el sistema de recuperación en tiempo de consulta

2. ¿Qué práctica previene mejor el problema de "perderse en el medio" durante la recuperación?

   - [ ] Usar el tamaño de fragmento más grande posible para maximizar el contexto
   - [ ] Embedding de documentos completos como fragmentos únicos
   - [ ] Aplicar fragmentación de tamaño fijo sin solapamiento
   - [x] Mantener bajo el conteo de fragmentos recuperados enfocándose en menos fragmentos de alta calidad

3. ¿Qué sucede cuando un fragmento de texto excede el límite máximo de tokens de un modelo de embedding?

   - [ ] El modelo genera un error y rechaza el fragmento
   - [ ] El modelo automáticamente divide el fragmento en dos embeddings
   - [x] El modelo trunca silenciosamente el fragmento, embebiendo solo la primera parte
   - [ ] El modelo aumenta la dimensión de su vector de salida para compensar

4. Un pipeline RAG muestra un Recall@k alto pero baja fidelidad. ¿Qué indica esto?

   - [ ] La capa de recuperación no está encontrando fragmentos relevantes
   - [ ] Tanto la recuperación como la generación necesitan mejoras
   - [x] La recuperación funciona pero el modelo está alucinando o ignorando el contexto
   - [ ] El modelo de embedding está produciendo vectores incorrectos

5. Para una búsqueda semántica en un catálogo de productos que requiere filtrado por atributos, ¿qué enfoque se recomienda?

   - [ ] Embeder todo el catálogo de productos como un fragmento grande
   - [x] Usar fragmentos cortos (1–3 oraciones) con atributos de producto almacenados como filtros de carga útil
   - [ ] Embeder solo los nombres de productos sin descripciones
   - [ ] Usar un modelo multilingüe incluso para catálogos de un solo idioma

6. ¿Por qué elegirías un modelo de embedding multilingüe grande sobre uno pequeño de propósito general?

   - [ ] Siempre produce menor latencia y menor costo
   - [ ] Tiene mejor desempeño en documentos técnicos de un solo idioma
   - [x] Maneja bases de conocimiento multilingües donde los usuarios consultan en diferentes idiomas
   - [ ] Requiere menos memoria que los modelos pequeños cuando se despliega a gran escala

[Pregunta a Rigo si necesitas ayuda para aclarar cualquiera de estos conceptos](https://4geeks.com/ask?query=can-you-help-me-understand-chunking-embedding-models-recall-at-k-faithfulness-and-embedding-strategies-in-rag-systems)