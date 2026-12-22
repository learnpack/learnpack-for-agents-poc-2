# 01.1 La Cadena RAG

Comprender cómo funciona la Generación Aumentada por Recuperación (RAG) en la práctica es clave para construir asistentes de IA confiables. Esta lección desglosa las **tres etapas** de la cadena RAG: **Recuperar**, **Aumentar** y **Generar**. Verás cómo cada etapa contribuye a producir respuestas fundamentadas y precisas.

---

## Etapa 1 — Recuperar

El primer paso es convertir la consulta del usuario en un **embedding vectorial** usando un modelo como `text-embedding-ada-002` de OpenAI. Este embedding captura el significado semántico de la consulta.

Luego, este vector se usa para buscar en una **base de datos vectorial** (por ejemplo, Qdrant) los fragmentos de documentos top-K que son semánticamente similares a la consulta.

```python
query_embedding = await embed_query(user_query)
retrieved_chunks = await vector_db.search(query_embedding, top_k=5)
```

Esta recuperación asegura que el sistema obtenga contexto que coincide estrechamente con la intención del usuario, no solo coincidencias de palabras clave.

## Etapa 2 — Aumentar

Los fragmentos recuperados se **inyectan en el prompt** junto con la consulta del usuario. Este prompt aumentado incluye instrucciones claras del sistema para guiar al modelo de lenguaje sobre cómo usar el contexto.

```markdown
Sistema: Eres un asistente de soporte. Usa solo el contexto a continuación para responder. Si el contexto no contiene la respuesta, di 'No lo sé.'

[Contexto: texto del fragmento 1... texto del fragmento 2... texto del fragmento 3...]

Usuario: {userQuery}
```

Esta augmentación explícita ayuda al modelo a fundamentar su respuesta en los datos recuperados, reduciendo la alucinación.

## Etapa 3 — Generar

Finalmente, el prompt aumentado se pasa al LLM para generar una respuesta.

```python
response = await llm.generate(prompt=augmented_prompt)
```

El modelo sintetiza información de múltiples fragmentos, mejorando la precisión y relevancia de la respuesta.

---

## Visualizando la Cadena RAG

```mermaid
flowchart TD
    A[Consulta del Usuario] --> B[Embed de la Consulta a Vector]
    B --> C[Búsqueda en Base de Datos Vectorial]
    C --> D[Recuperar Fragmentos Top-K]
    D --> E[Aumentar Prompt con Contexto]
    E --> F[LLM Genera Respuesta]
    F --> G[Usuario Recibe Respuesta]
```

Este diagrama muestra el flujo desde la pregunta del usuario a través del embedding, recuperación, aumento y generación, terminando con la respuesta final.

---

## Tendencias Actuales que Mejoran la Cadena RAG

- **Búsqueda Híbrida:** Combina similitud vectorial con métodos basados en palabras clave (como BM25) para capturar tanto coincidencias semánticas como exactas.

- **Reordenamiento:** Un segundo modelo vuelve a puntuar los fragmentos recuperados para destacar los más relevantes antes de la generación.

- **Reescritura de Consultas:** Usa un LLM para parafrasear o descomponer consultas complejas, mejorando la recuperación.

- **RAG Agente:** Un agente inteligente decide dinámicamente cuándo y qué recuperar, optimizando la eficiencia.

Estas técnicas refinan la calidad de la recuperación, lo que impacta directamente en la fiabilidad y relevancia de las respuestas generadas.

---

Comprender esta cadena te capacita para diseñar sistemas RAG que efectivamente cierren la brecha de conocimiento en los LLM fundamentando sus respuestas en información actualizada y relevante.