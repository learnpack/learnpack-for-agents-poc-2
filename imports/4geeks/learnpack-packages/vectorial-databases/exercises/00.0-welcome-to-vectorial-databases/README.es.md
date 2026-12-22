# 00.0 Bienvenido a las Bases de Datos Vectoriales

Imagina buscar información escribiendo palabras exactas y no obtener resultados útiles porque las palabras que usaste no coinciden exactamente con el texto almacenado. Esta es una frustración común con las búsquedas tradicionales por palabras clave.

## Por qué Importa la Búsqueda por Similitud Semántica

La búsqueda por similitud semántica va más allá de coincidir palabras exactas. Ayuda a los sistemas a entender el *significado* detrás de tu consulta y encontrar información relacionada en concepto, incluso si las palabras exactas son diferentes.

Por ejemplo, si preguntas, "¿Cuál es la política de la empresa sobre el trabajo remoto?" una búsqueda por palabras clave podría encontrar solo documentos que contengan la frase "trabajo remoto." Pero la búsqueda semántica puede encontrar documentos sobre "arreglos de trabajo flexibles," "equipos distribuidos," o "directrices para trabajar desde casa" porque comparten el mismo significado.

![GENERANDO: Ilustración conceptual que muestra dos métodos de búsqueda: a la izquierda, una búsqueda por palabras clave encuentra solo coincidencias exactas resaltadas en documentos; a la derecha, una búsqueda por similitud semántica encuentra documentos con significados relacionados aunque se usen palabras diferentes, representado por grupos de documentos relacionados conectados por flechas, codificados por colores para diferenciar coincidencias por palabras clave y coincidencias semánticas, con anotaciones que explican el concepto](/.learn/assets/a1fxn7vf31b)

## El Desafío con las Bases de Datos Tradicionales

Las bases de datos SQL y NoSQL tradicionales son excelentes para coincidencias exactas y consultas estructuradas, pero tienen dificultades con la similitud semántica porque:

- Se basan en coincidir palabras clave o valores exactos.
- No pueden medir la "cercanía" de significados entre textos.
- Carecen de la capacidad para indexar o buscar basándose en el significado.

## Qué Cubrirá Este Curso

A lo largo de este curso, aprenderás:

- Por qué las bases de datos tradicionales no son adecuadas para la búsqueda por similitud semántica.
- Qué son las bases de datos vectoriales y cómo almacenan datos como vectores (embeddings) emparejados con metadatos.
- Cómo funciona la búsqueda vectorial internamente, incluyendo métricas de distancia y técnicas de indexación.
- Cómo se estructura la información en bases de datos vectoriales para mejorar los resultados de búsqueda.

Estos conceptos forman la base de los sistemas modernos de búsqueda semántica y aplicaciones de recuperación impulsadas por IA.