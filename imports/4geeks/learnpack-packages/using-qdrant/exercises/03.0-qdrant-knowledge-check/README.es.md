# 03.0 Verificación de Conocimientos de Qdrant

Selecciona la respuesta correcta para cada pregunta.

1. ¿Qué es una **colección** en Qdrant?

   - [ ] Una lista de los resultados top-K devueltos por una consulta
   - [ ] Un archivo JSON que almacena incrustaciones vectoriales en disco
   - [x] Un contenedor para puntos que comparten la misma dimensión vectorial y métrica de distancia
   - [ ] Un objeto Python que contiene la configuración del cliente Qdrant

2. Un desarrollador crea una colección Qdrant con tamaño=768 y luego intenta insertar puntos de un modelo de incrustación que produce vectores de 1536 dimensiones. ¿Qué sucede?

   - [ ] Qdrant trunca automáticamente los vectores para ajustarlos al límite de 768 dimensiones
   - [ ] La inserción tiene éxito pero los resultados de búsqueda son inexactos
   - [x] Qdrant rechaza cada inserción con un error de incompatibilidad de dimensiones
   - [ ] La colección se redimensiona automáticamente a 1536 dimensiones

3. ¿Qué característica de Qdrant permite filtrar resultados de búsqueda por metadatos sin ejecutar una consulta separada?

   - [ ] Recorrido del grafo HNSW
   - [ ] El parámetro size en VectorParams
   - [x] Filtrado de payload usando FieldCondition dentro de un objeto Filter
   - [ ] El parámetro distance en VectorParams

4. ¿Qué hace el método upsert cuando se llama con un ID de punto que ya existe en la colección?

   - [ ] Genera un error — los puntos existentes no pueden ser sobrescritos
   - [ ] Crea un punto duplicado con el mismo ID
   - [x] Reemplaza el vector y el payload del punto existente con los nuevos valores
   - [ ] Fusiona el nuevo payload con el payload existente

5. ¿Qué métrica de distancia debe usarse al crear una colección Qdrant que almacenará incrustaciones de texto de un modelo entrenado con similitud coseno?

   - [ ] Euclidiana
   - [ ] Manhattan
   - [ ] Producto punto
   - [x] Coseno

6. Un desarrollador necesita eliminar un fragmento de documento obsoleto específico de Qdrant. ¿Qué método maneja esto correctamente?

   - [ ] El método upsert con un vector vacío
   - [ ] El método set_payload con un payload vacío
   - [ ] El método create_collection para reconstruir la colección sin el fragmento
   - [x] El método delete con el ID del punto en points_selector

[Pregunta a Rigo para ayuda con conceptos de Qdrant](https://4geeks.com/ask?query=help-me-understand-qdrant-core-concepts-and-operations)