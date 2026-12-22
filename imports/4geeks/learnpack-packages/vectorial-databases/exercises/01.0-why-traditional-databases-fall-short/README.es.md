# 01.0 Por qué las bases de datos tradicionales se quedan cortas

Cuando buscas información usando bases de datos tradicionales como SQL o NoSQL, el sistema busca coincidencias exactas o patrones específicos en los datos. Pero, ¿qué sucede cuando quieres encontrar información que sea *similar en significado* en lugar de una coincidencia exacta de palabras? Aquí es donde las bases de datos tradicionales tienen dificultades.

## Lo que hacen bien las bases de datos SQL y NoSQL

- Las **bases de datos SQL** sobresalen en consultas estructuradas: encontrar coincidencias exactas, filtrar por rangos y unir tablas basándose en claves.
- Las **bases de datos NoSQL** como MongoDB o Redis están optimizadas para búsquedas rápidas por clave, recuperación de documentos o datos de series temporales.

Ambas dependen de coincidir valores exactos o palabras clave.

## El desafío de la similitud semántica

La similitud semántica significa encontrar texto que *signifique lo mismo* aunque las palabras sean diferentes. Por ejemplo, "coche" y "automóvil" tienen el mismo significado pero son palabras distintas.

Las bases de datos tradicionales no pueden realizar búsquedas de similitud semántica de manera efectiva porque:

- No existe una columna o índice para el "significado".
- Consultas como `WHERE description = 'zapatillas para correr'` solo encuentran coincidencias exactas.
- Operadores como `LIKE` coinciden con subcadenas pero no con el significado.
- La búsqueda de texto completo coincide con palabras clave pero no puede entender conceptos.

## Por qué LIKE y la búsqueda de texto completo no son suficientes

- `LIKE` busca subcadenas, por lo que "correr" coincide con "corriendo" pero no con "trotar".
- La búsqueda de texto completo indexa palabras clave pero trata "infarto" y "ataque cardíaco" como diferentes porque no comparten palabras clave.

## La similitud semántica requiere un enfoque diferente

Encontrar elementos semánticamente similares significa comparar el *significado* de la consulta con cada elemento almacenado, lo cual es fundamentalmente diferente de búsquedas exactas o escaneos.

## Ejemplos

- Una consulta SQL `WHERE description = 'zapatillas para correr'` no devuelve resultados si el producto se llama "calzado de entrenamiento". Una búsqueda semántica lo encontraría porque los significados son cercanos.
- Una búsqueda de texto completo en MongoDB para "ataque cardíaco" no devuelve documentos sobre "infarto", pero la búsqueda semántica sí.

Comprender estas limitaciones explica por qué se creó un nuevo tipo de base de datos — una base de datos vectorial — para manejar la búsqueda de similitud semántica.