# 03.0 Evaluación de Bases de Datos Vectoriales

Selecciona la respuesta correcta para cada pregunta.

1. ¿Por qué una base de datos SQL no puede realizar búsquedas de similitud semántica de manera eficiente?

   - [ ] Las bases de datos SQL no pueden almacenar texto de más de 255 caracteres
   - [ ] SQL requiere que todos los datos estén en formato JSON
   - [x] SQL está diseñado para coincidencias exactas y consultas por rango, no para encontrar elementos que sean semánticamente cercanos a una consulta
   - [ ] Las bases de datos SQL no soportan indexación

2. ¿Qué representa un embedding (vector)?

   - [ ] Una imagen comprimida del documento original
   - [ ] Un identificador único asignado a cada registro
   - [ ] Un índice de palabras clave de las palabras más frecuentes en un documento
   - [x] Una representación numérica del significado de un fragmento de texto, donde significados similares producen vectores similares

3. ¿Por qué se utiliza la búsqueda aproximada del vecino más cercano (ANN) en lugar de la búsqueda exacta del vecino más cercano?

   - [x] La búsqueda exacta compara cada vector almacenado con la consulta, lo cual es demasiado lento a gran escala; ANN sacrifica un poco de precisión para ganar mucha velocidad
   - [ ] ANN siempre devuelve resultados más precisos que la búsqueda exacta
   - [ ] La búsqueda exacta requiere que todos los vectores tengan la misma dimensión, lo que limita su uso
   - [ ] ANN se usa porque las bases de datos vectoriales no pueden almacenar suficientes vectores para que la búsqueda exacta funcione

4. ¿Qué métrica de distancia mide el ángulo entre dos vectores y es la más comúnmente usada para embeddings de texto?

   - [ ] Distancia euclidiana
   - [ ] Distancia Manhattan
   - [ ] Producto punto
   - [x] Similitud coseno

5. Un sistema RAG indexa tanto documentación de Python como de JavaScript. Sin filtrado por metadatos, una pregunta sobre Python a veces recupera respuestas de JavaScript. ¿Cuál es la causa raíz?

   - [ ] La base de datos vectorial está almacenando registros duplicados
   - [ ] El modelo de embedding no puede procesar código
   - [x] El mismo concepto descrito en dos lenguajes produce vectores casi idénticos, por lo que la similitud vectorial por sí sola no puede distinguirlos
   - [ ] El umbral de similitud está configurado demasiado alto

6. ¿Qué es una colección en una base de datos vectorial?

   - [ ] Una tabla SQL que almacena embeddings vectoriales como un tipo de columna
   - [ ] Una lista de los K vectores más similares devueltos por una búsqueda
   - [x] Un contenedor lógico para puntos que comparten la misma dimensión vectorial y métrica de distancia
   - [ ] Una capa de caché que almacena resultados de búsqueda recientes para una recuperación más rápida

[Pregunta a Rigo sobre bases de datos vectoriales](https://4geeks.com/ask?query=vectorial-database-assessment)