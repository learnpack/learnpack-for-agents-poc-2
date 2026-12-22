# 01.1 Qué es el Embedding

Los modelos de embedding son el núcleo para convertir texto en algo que las máquinas pueden entender y buscar de manera eficiente. Transforman fragmentos de texto en vectores numéricos de longitud fija que capturan el **significado semántico** del contenido.

## ¿Qué Hace un Modelo de Embedding?

Imagina que tienes una oración como "El gato se sentó en la alfombra." Un modelo de embedding transforma esta oración en una lista de números (un vector), por ejemplo, `[0.12, 0.85, 0.33, ...]`. Cada número representa una coordenada en un espacio de alta dimensión donde los significados similares están cerca unos de otros.

![GENERANDO: Ilustración conceptual de modelos de embedding que transforman fragmentos de texto en vectores numéricos de longitud fija representados como puntos en un espacio semántico de alta dimensión, donde textos semánticamente similares se agrupan juntos, mostrados como grupos de colores con flechas que indican la transformación del texto bruto a vectores](/.learn/assets/togsdqtcovk)

Esto significa que las oraciones con significados similares tendrán vectores que están cerca entre sí, permitiendo una **búsqueda semántica** efectiva.

## Parámetros Clave de los Modelos de Embedding

- **Dimensión de Salida**: Esta es la longitud del vector que produce el modelo. Por ejemplo, el modelo `all-MiniLM-L6-v2` genera vectores con 384 dimensiones. Tu base de datos de vectores (como Qdrant) debe estar configurada para almacenar vectores de este tamaño.

- **Longitud Máxima de Tokens**: La mayoría de los modelos de embedding tienen un límite en la cantidad de tokens (aproximadamente palabras o fragmentos de palabras) que pueden procesar a la vez. Por ejemplo, un límite común es 512 tokens. Si tu fragmento de texto es más largo, el modelo lo truncará silenciosamente, embebiendo solo la primera parte. Esto puede causar problemas de recuperación si la información importante está más allá del límite.

- **Dominio Destinado**: Algunos modelos están entrenados específicamente para ciertos tipos de texto, como código o prosa general. Elegir un modelo adecuado para tu contenido mejora la calidad del embedding.

## Mejores Prácticas para Usar Embeddings

- **El Tamaño del Fragmento Importa**: Asegúrate de que tus fragmentos encajen dentro del límite de tokens del modelo para evitar truncamientos silenciosos.

- **Usa el Mismo Modelo para Documentos y Consultas**: Los embeddings de diferentes modelos viven en espacios semánticos distintos. Mezclarlos conduce a puntuaciones de similitud sin sentido y malos resultados de búsqueda.

- **Deja que el LLM Sintetice las Respuestas**: En lugar de elegir manualmente el "mejor" fragmento de los resultados de búsqueda, permite que tu modelo de lenguaje combine información de múltiples fragmentos recuperados. Esto aprovecha la fortaleza del LLM en la síntesis.

## Escenario de Ejemplo

Supongamos que embebes tus documentos usando `all-MiniLM-L6-v2` pero accidentalmente embebes las consultas de usuario con `text-embedding-3-small`. Los vectores no serán comparables y tus resultados de búsqueda serán aleatorios e irrelevantes.

En conjunto, elegir el modelo correcto, usarlo tanto en documentos como en consultas, y dimensionar tus fragmentos dentro del límite de tokens del modelo forman la base para embeddings que impulsan una búsqueda semántica confiable.