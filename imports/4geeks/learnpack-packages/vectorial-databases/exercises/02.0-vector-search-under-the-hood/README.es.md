# 02.0 Búsqueda Vectorial Bajo el Capó

Comprender cómo funciona la búsqueda vectorial bajo la superficie te proporciona una perspectiva poderosa para abordar desafíos de similitud semántica. Vamos a sumergirnos en los conceptos clave que hacen que la búsqueda vectorial sea efectiva y eficiente.

![GENERANDO: Ilustración conceptual que muestra un espacio semántico de alta dimensión con vectores representados como flechas apuntando en diferentes direcciones. El vector de consulta está resaltado, con vectores cercanos mostrados en verde indicando alta similitud, y vectores distantes en rojo indicando baja similitud. La ilustración incluye capas que representan el índice HNSW navegando desde vecindarios amplios a finos, con flechas que muestran la ruta de búsqueda que reduce candidatos de manera eficiente. Las anotaciones explican la similitud coseno como medida de ángulo y el equilibrio entre búsqueda exacta y aproximada. Los elementos codificados por colores y las formas simplificadas ayudan a los aprendices a comprender los conceptos abstractos de búsqueda vectorial e indexación.](/.learn/assets/cddbt1n44ca)

## ¿Qué intenta resolver la búsqueda vectorial?

Dado un **vector de consulta** (una representación numérica de tu entrada de búsqueda), el objetivo es encontrar los vectores almacenados que estén **más cercanos** en significado. Pero, ¿cómo medimos la "cercanía"?

## Métricas de distancia: Midiendo la similitud

Una **métrica de distancia** cuantifica qué tan similares o diferentes son dos vectores. Diferentes métricas capturan distintas nociones de similitud:

- **Similitud coseno**: Mide el ángulo entre dos vectores, ignorando su longitud. Se enfoca en la dirección, siendo ideal para incrustaciones de texto donde el significado se codifica en la orientación más que en la magnitud.

- **Producto punto**: Considera tanto el ángulo como la magnitud. Útil cuando la longitud del vector codifica confianza o importancia.

- **Distancia euclidiana**: Mide la distancia en línea recta entre dos puntos en el espacio. Comúnmente usada para incrustaciones de imágenes o características numéricas densas.

### Ejemplo:

Imagina dos oraciones:

- "Me encanta la pizza"
- "La pizza es mi comida favorita"

Sus vectores apuntan en direcciones similares, por lo que su **similitud coseno** es alta, indicando cercanía semántica.

## Búsqueda exacta vs. aproximada del vecino más cercano

- **Búsqueda exacta del vecino más cercano** compara el vector de consulta con cada vector almacenado para encontrar las coincidencias más cercanas. Aunque es precisa, este enfoque es **impráctico a gran escala** porque requiere escanear millones de vectores.

- **Búsqueda aproximada del vecino más cercano (ANN)** sacrifica un poco de precisión para obtener una gran mejora en velocidad. Devuelve resultados "lo suficientemente cercanos" en milisegundos, siendo perfecta para aplicaciones del mundo real.

## Por qué la indexación importa: El papel de HNSW

Buscar millones de vectores sin un índice es como encontrar una aguja en un pajar revisando cada paja. Las estructuras de indexación organizan los vectores para acelerar la búsqueda.

**HNSW (Small World Navegable Jerárquico)** es un índice basado en grafos que:

- Navega desde capas de similitud amplias a finas.
- Elimina rápidamente la mayoría de los candidatos.
- Encuentra vecinos más cercanos de manera eficiente.

Piénsalo como usar un mapa con puntos de referencia para encontrar tu destino sin visitar cada ciudad.

Estos principios permiten que las bases de datos vectoriales encuentren información semánticamente relevante rápida y precisamente.