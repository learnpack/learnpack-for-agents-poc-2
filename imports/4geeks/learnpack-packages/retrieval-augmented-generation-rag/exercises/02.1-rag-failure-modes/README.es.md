# 02.1 Modos de Fallo de RAG

Los sistemas de Generación Aumentada por Recuperación (RAG) son potentes pero pueden fallar cuando trampas comunes, o **anti-patrones**, degradan la calidad de su salida. Entender estos modos de fallo es esencial para construir asistentes de IA confiables que proporcionen respuestas precisas y dignas de confianza.

---

## Anti-Patrones en el Lado de la Recuperación

Estos problemas surgen de cómo se fragmentan y preparan los documentos para la recuperación:

1. **Fragmentos Demasiado Grandes**: Cuando los fragmentos contienen información irrelevante excesiva, el modelo tiene dificultades para enfocarse. Por ejemplo, un chatbot de comercio electrónico que recibe un fragmento de 5 párrafos mezclando especificaciones de producto y texto de marketing puede producir respuestas confusas.

2. **Fragmentos Demasiado Pequeños**: Los fragmentos sobre-fragmentados pierden contexto. Un fragmento con solo "como vimos antes" es insignificante por sí solo, causando alucinaciones o conjeturas.

3. **Ignorar los Límites Naturales del Contenido**: Dividir párrafos a mitad de oración rompe el flujo semántico. Un asistente legal que recibe media oración sobre un precedente no puede razonar correctamente.

4. **Contenido Sucio**: Encabezados estándar, menús de navegación o artefactos HTML contaminan los embeddings, llevando a recuperaciones irrelevantes. Por ejemplo, un asistente de noticias que recupera texto de navegación del sitio en lugar del contenido del artículo.

5. **Sin Contexto del Fragmento**: Fragmentos sin metadatos de fuente (título, sección) dificultan que el modelo cite o razone sobre la procedencia.

---

## Anti-Patrones de Embedding y Recuperación

6. **Incluir Preguntas con Respuestas en el Embedding**: Indexar pares FAQ como "P:... R:..." confunde la búsqueda semántica al mezclar vectores de pregunta y respuesta.

7. **No Filtrar por Metadatos**: Sin filtros, descripciones similares en diferentes idiomas (p. ej., funciones de Python vs. JavaScript) pueden ser indistinguibles, causando recuperaciones erróneas.

8. **Confiar Ciegamente en la Similaridad Top-1**: El vector más cercano no siempre es la mejor respuesta; reordenar o considerar los resultados top-K mejora la relevancia.

9. **Sin Umbral de Similaridad**: Devolver el fragmento menos diferente incluso cuando es irrelevante conduce a respuestas confiadas pero incorrectas.

---

## Envenenamiento de Datos: Un Riesgo Crítico

**El envenenamiento de datos** ocurre cuando atacantes inyectan contenido manipulado y engañoso en la base de conocimiento para manipular las respuestas del modelo. Por ejemplo, un competidor que sube especificaciones falsas de producto para sesgar las respuestas del chatbot.

### Estrategias de Mitigación:

- **Validar y Sanitizar el Contenido al Ingresar**: Revisar documentos en busca de datos sospechosos o malformados antes de indexar.
- **Restringir el Acceso de Escritura**: Solo usuarios confiables pueden añadir o modificar contenido de la base de conocimiento.
- **Auditar los Fragmentos Recuperados**: Monitorear patrones anómalos o contenido inesperado.
- **Monitorear el Comportamiento del Modelo**: Detectar cambios súbitos en la salida que puedan indicar envenenamiento.

Cada anti-patrón reduce en última instancia la precisión de la recuperación o la claridad de las instrucciones, llevando a una calidad de salida degradada. El envenenamiento de datos es un problema de confianza: dado que el LLM confía en el contexto recuperado, el contexto debe ser confiable.

Una buena higiene de RAG — fragmentación cuidadosa, filtrado, establecimiento de umbrales y validación de contenido — previene la mayoría de fallos y mantiene su sistema confiable.