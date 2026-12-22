# 00.0 Bienvenido a Qdrant

![GENERANDO: Ilustración conceptual de Qdrant como la columna vertebral de sistemas de búsqueda y recuperación semántica: un centro central etiquetado como "Base de Datos Vectorial Qdrant" conectado mediante flechas a diversas fuentes de datos y aplicaciones, simbolizando capacidades rápidas y significativas de búsqueda y filtrado, con elementos codificados por colores que representan vectores, cargas útiles y colecciones, diseñado en un estilo amigable y simplificado para transmitir el papel central de Qdrant en sistemas modernos de conocimiento impulsados por IA](/.learn/assets/36cfykiu6u9)

## El Problema que Resuelve Qdrant

Imagina un sistema que entiende el significado detrás de tus datos, no solo las palabras. Esta es la promesa de la **búsqueda semántica** — encontrar información basada en el contexto y la relevancia en lugar de coincidencias exactas.

En el corazón de esta capacidad se encuentra una **base de datos vectorial**, una tecnología especializada diseñada para almacenar y buscar datos representados como vectores — representaciones numéricas que capturan la esencia de textos, imágenes u otro contenido.

**Qdrant** es una base de datos vectorial de última generación, de código abierto, construida para velocidad, escalabilidad y flexibilidad. Escrita en Rust, ofrece filtrado nativo y persistencia, lo que la hace ideal para aplicaciones del mundo real donde la recuperación rápida y precisa es esencial.

### Lo que Lograrás en Este Curso

Al final de este curso, podrás:

- Entender dónde encaja Qdrant dentro de una canalización de Generación Aumentada por Recuperación (RAG).
- Dominar los conceptos clave de Qdrant: colecciones, puntos, vectores y cargas útiles.
- Configurar y conectar a una instancia de Qdrant usando Python.
- Crear colecciones adaptadas a tus modelos de incrustación.
- Insertar (actualizar o agregar) puntos de datos con vectores y metadatos.
- Realizar búsquedas semánticas que devuelven resultados relevantes rápidamente.
- Filtrar resultados de búsqueda basados en metadatos para refinar consultas.
- Gestionar tus datos almacenados de manera efectiva, incluyendo la actualización y eliminación de puntos.

### Por Qué Qdrant es Importante

En sistemas de producción, depender de soluciones en memoria o almacenes vectoriales no persistentes puede llevar a pérdida de datos y problemas de escalabilidad. Qdrant resuelve estos problemas combinando:

- **Persistencia:** Tus datos sobreviven a reinicios y escalan según tus necesidades.
- **Filtrado:** Combina similitud vectorial con restricciones de metadatos en una sola consulta.
- **Velocidad:** Impulsado por el algoritmo HNSW, las búsquedas devuelven resultados en milisegundos.
- **Flexibilidad:** De código abierto y autoalojable, dándote control sobre tu infraestructura.

Estas capacidades forman la base práctica de los sistemas modernos de recuperación impulsados por IA, desde bases de conocimiento hasta canalizaciones RAG en producción.