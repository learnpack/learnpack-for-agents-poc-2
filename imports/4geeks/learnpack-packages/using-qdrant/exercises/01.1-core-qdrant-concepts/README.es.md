# 01.1 Conceptos Básicos de Qdrant

![GENERANDO: Ilustración conceptual del modelo de datos de Qdrant que muestra una colección que contiene múltiples puntos, cada uno con un vector y carga útil. El flujo de búsqueda está representado por un vector de consulta comparado con los vectores de los puntos, filtrado por metadatos de la carga útil, devolviendo los puntos que mejor coinciden. La ilustración usa codificación de colores para diferenciar colecciones, puntos, vectores y cargas útiles, con anotaciones que explican cada componente y el proceso de búsqueda.](/.learn/assets/swh0ync3x6)

## Entendiendo los Componentes Fundamentales de Qdrant

En Qdrant, dominar el vocabulario básico es esencial para usar eficazmente la base de datos en búsquedas semánticas y aplicaciones RAG. Exploremos los componentes fundamentales: **colecciones**, **puntos**, **vectores** y **cargas útiles**.

### ¿Qué es una Colección?

Una **colección** es como un contenedor o una tabla que contiene muchos puntos. Todos los puntos en una colección comparten la misma **dimensión vectorial** y **métrica de distancia**. Piénsalo como una carpeta donde todos los archivos tienen el mismo formato.

- **Dimensión vectorial**: El tamaño del vector de incrustación (por ejemplo, 768 para muchos modelos de texto).
- **Métrica de distancia**: Cómo se mide la similitud (por ejemplo, coseno, producto punto, euclidiana).

### ¿Qué es un Punto?

Un **punto** es un registro único en Qdrant. Consiste en tres partes:

1. **ID**: Un identificador único (entero o UUID).
2. **Vector**: El arreglo de incrustación que representa el significado semántico.
3. **Carga útil**: Un objeto JSON que contiene metadatos como título, fuente, idioma o versión.

#### Ejemplo de un Punto

```json
{
  "id": 42,
  "vector": [0.12, -0.87, 0.34, ...],
  "payload": {
    "title": "Guía de Autenticación",
    "url": "/docs/auth",
    "language": "en",
    "version": "v3"
  }
}
```

### Tipos de Vectores

Qdrant soporta tres tipos de vectores, cada uno adecuado para diferentes casos de uso:

- **Vectores densos**: Arreglos de punto flotante de longitud fija, estándar para búsqueda semántica (por ejemplo, incrustaciones de texto).
- **Vectores dispersos**: Mayormente ceros, eficientes para búsqueda por palabras clave o híbrida.
- **Multivectores**: Matrices de vectores por punto, usados en modelos de interacción a nivel de token como ColBERT.

Para la mayoría de tareas de búsqueda de texto, los **vectores densos** son la opción correcta. Los vectores dispersos son útiles al combinar búsqueda por palabras clave y semántica, mientras que los multivectores son avanzados y se usan para coincidencias precisas a nivel de token.

### ¿Cómo Funciona la Búsqueda?

Cuando realizas una búsqueda, Qdrant compara tu **vector de consulta** contra todos los vectores de puntos en la colección usando la métrica de distancia de la colección. También puedes filtrar resultados por campos de la carga útil para acotar la búsqueda.

Esta combinación te permite recuperar elementos semánticamente similares enriquecidos con metadatos, habilitando aplicaciones potentes como filtrar publicaciones en redes sociales por idioma o tweets por tema.

Juntos, colecciones, puntos y vectores forman la base que hace que la búsqueda semántica de Qdrant sea flexible y poderosa.