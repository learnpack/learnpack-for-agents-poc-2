---
readingTime:
  minutes: 1.63
  words: 407
fkglResult: 8.3
---

# 01.0 Qué es el Chunking

El chunking es el proceso de dividir un documento grande en piezas más pequeñas y significativas llamadas **chunks**. Cada chunk debe ser **autosuficiente**, es decir, que pueda entenderse por sí solo sin necesidad de leer el texto circundante. Este paso es crucial en la canalización de ingestión RAG porque determina cómo se representarán y recuperarán tus datos más adelante.

## ¿Por qué es importante el Chunking?

- **Chunks demasiado grandes**: Cuando los chunks son muy grandes, sus embeddings promedian muchas ideas, volviéndolos vagos y menos precisos para la recuperación.
- **Chunks demasiado pequeños**: Cuando los chunks son muy pequeños, pierden contexto y se vuelven difíciles de interpretar por sí solos (por ejemplo, un fragmento de oración como "como se mencionó antes" sin el contenido anterior).

Encontrar el tamaño adecuado del chunk depende del tipo de documento y del caso de uso.

## Estrategias comunes de Chunking

1. **Chunking de tamaño fijo**: Dividir el texto cada N caracteres o tokens, opcionalmente con algo de solapamiento. Simple pero ciego a la estructura del contenido.
2. **Chunking basado en oraciones**: Dividir en los límites de las oraciones. Mejor para prosa, pero las oraciones varían en longitud.
3. **Chunking basado en párrafos**: Dividir en los saltos de párrafo. Respeta las unidades naturales del contenido.
4. **Chunking semántico**: Usar modelos de embeddings para detectar cambios de tema y dividir en consecuencia. Calidad más alta pero más complejo y costoso.

## Cinco anti-patrones de Chunking a evitar

1. **Chunks demasiado grandes o demasiado pequeños**: Evitar extremos; adaptar el tamaño del chunk al tipo de documento.
2. **Dividir a mitad de oración o párrafo**: Crea texto huérfano que los embeddings no pueden representar bien.
3. **No limpiar el contenido**: Elementos repetitivos como encabezados, menús o disclaimers contaminan los embeddings.
4. **No incluir contexto en los chunks**: Los chunks que hacen referencia a otras partes sin incluir contexto confunden la recuperación.
5. **Embeddings de pares de preguntas y respuestas como chunks únicos**: Los embeddings se vuelven ambiguos, reduciendo la calidad de la recuperación.

## Consejos prácticos

- Usa **solapamiento** entre chunks (por ejemplo, 10-20%) para evitar cortar conceptos a la mitad.
- Añade **inyección de contexto** incluyendo títulos de documentos o encabezados de secciones en los chunks.
- Siempre **limpia** tu texto antes de hacer chunking para eliminar ruido.
- Mantén **bajo el número de chunks y alta la calidad**: recuperar demasiados chunks a la vez hace que el LLM pierda información enterrada en el medio — un problema conocido como **"perdido en el medio"**. Menos chunks de alta calidad superan consistentemente a muchos ruidosos.

## Ejemplos

- Un chunk de contrato legal es más largo que un chunk de mensaje de chat debido a la diferente densidad de contenido.
- Solapar oraciones entre chunks asegura que las consultas sobre temas en los límites alcancen chunks relevantes.

Dominando las estrategias de chunking y evitando estos anti-patrones, construyes la base para embeddings que son precisos, enfocados y efectivos en el momento de la recuperación.