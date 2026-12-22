# 01.1 Qué es una Base de Datos Vectorial

Cuando escuchas "base de datos vectorial", piensa en un sistema de almacenamiento especializado diseñado para contener y buscar datos basados en el **significado** en lugar de palabras exactas. Pero, ¿qué almacena exactamente?

![GENERANDO: Diagrama técnico que muestra la estructura de un registro en una base de datos vectorial: una caja de ID único conectada a un vector de incrustación representado como un arreglo numérico multidimensional, y una caja de carga útil que contiene campos de metadatos como ID de producto, título, categoría y URL. Flechas indican la relación entre el ID, el vector y la carga útil, enfatizando cómo forman un registro completo usado para búsqueda y recuperación semántica. El diagrama usa etiquetas claras y codificación de colores para diferenciar componentes, ayudando a entender cómo las bases de datos vectoriales almacenan y organizan datos.](/.learn/assets/n7jgqp0r96n)

## El Núcleo de una Base de Datos Vectorial: Registros

Cada registro en una base de datos vectorial combina dos partes esenciales:

1. **Vector de Incrustación**: Esta es una lista de números de longitud fija (por ejemplo, un arreglo flotante de 768 dimensiones) que codifica el significado semántico de un fragmento de datos — como texto, imágenes o audio. En lugar de almacenar el texto crudo "Zapatillas ligeras para correr con suelas acolchonadas", la base de datos almacena un vector que captura la esencia de esa descripción en un espacio de alta dimensión.

2. **Carga Útil**: Son los metadatos adjuntos al vector, que proporcionan contexto e información accionable. Puede incluir IDs de producto, títulos, categorías, URLs, marcas de tiempo u otros detalles relevantes.

Juntos, forman un registro con un ID único, el vector de incrustación y la carga útil.

## Por Qué Ambas Partes Importan

- El **vector de incrustación** permite que la base de datos encuentre elementos que son semánticamente similares — es decir, que "significan" lo mismo, aunque las palabras sean diferentes.
- La **carga útil** hace que los resultados recuperados sean útiles al proporcionar información legible para humanos y contexto.

Por ejemplo, en una aplicación de comercio electrónico, el vector podría representar el significado de una descripción de producto, mientras que la carga útil incluye el nombre del producto, precio y categoría.

## Casos de Uso Comunes

- **Búsqueda Semántica**: Encontrar documentos o productos que coincidan con la intención del usuario, no solo con palabras clave. Por ejemplo, Spotify recomendando canciones similares en estado de ánimo o género basándose en la similitud vectorial.
- **Sistemas de Recomendación**: Sugerir elementos relacionados con lo que un usuario ha gustado, como Instagram mostrando publicaciones similares a las que un usuario interactuó.
- **Generación Aumentada por Recuperación (RAG)**: Recuperar fragmentos de conocimiento relevantes de una base de datos vectorial para aumentar respuestas generadas por IA.

Entender esta estructura de registro es esencial para preparar datos que serán indexados y consultados eficazmente en bases de datos vectoriales.