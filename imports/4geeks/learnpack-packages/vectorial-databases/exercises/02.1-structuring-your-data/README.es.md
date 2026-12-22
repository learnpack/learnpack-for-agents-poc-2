# 02.1 Estructurando Tus Datos

En las bases de datos vectoriales, cómo organizas y almacenas tus datos es tan importante como cómo los buscas. Exploremos la anatomía de un registro, el papel de las colecciones y cómo combinar el filtrado de metadatos con la búsqueda vectorial mejora tus resultados.

## Anatomía de un Registro

Cada elemento almacenado en una base de datos vectorial es un **registro** compuesto por tres partes esenciales:

1. **ID Único**: Un identificador distinto para el registro, como "prod123" o "func456".
2. **Vector (Embedding)**: Una representación numérica de alta dimensión (por ejemplo, un arreglo de 768 dimensiones en punto flotante) que codifica el significado semántico del elemento.
3. **Carga Útil (Metadatos)**: Datos JSON arbitrarios que proporcionan contexto sobre el vector, como categoría, marca, idioma o fecha.

> **¿Por qué es importante la carga útil?**
>
> Los vectores por sí solos son solo números sin significado para humanos o aplicaciones. La carga útil da contexto al vector, haciendo que los resultados recuperados sean accionables y comprensibles.

![GENERANDO: Diagrama técnico que ilustra la estructura de un registro en una base de datos vectorial: una caja etiquetada "Registro" que contiene tres partes etiquetadas "ID Único", "Vector (embedding)" con un ícono de vector de 768 dimensiones, y "Carga Útil (metadatos)" mostrando campos JSON como categoría, idioma y precio. Múltiples registros están agrupados dentro de una caja más grande etiquetada "Colección" que impone la misma dimensión vectorial y métrica de distancia. Flechas indican cómo las consultas incluyen vector y filtrado de metadatos para recuperar registros relevantes eficientemente. El diagrama usa líneas limpias, esquema de colores azul y gris, y etiquetas claras para mostrar relaciones y flujo de datos.](/.learn/assets/xj5kkriqqr)

### Ejemplo

Imagina un registro de producto:

```json
{
  "id": "prod123",
  "vector": [0.12, -0.87, 0.34, ...],
  "payload": {
    "category": "shoes",
    "brand": "Nike",
    "price": 120
  }
}
```

Aquí, el vector codifica el significado de la descripción del producto, mientras que la carga útil nos dice que es un zapato Nike que cuesta $120.

## Colecciones: Organizando Tus Registros

Una **colección** es un contenedor lógico que agrupa registros que comparten la misma dimensión vectorial y métrica de distancia. Piénsalo como una tabla especializada en SQL:

- Todos los vectores en una colección tienen el mismo tamaño (por ejemplo, 768 floats).
- Todos los vectores usan la misma medida de similitud (por ejemplo, similitud coseno).

Esta consistencia es crucial porque diferentes modelos de embedding producen vectores de distintos tamaños y requieren diferentes métricas de distancia.

### Ejemplo

Podrías tener dos colecciones:

- `python_functions`: almacena embeddings de fragmentos de código Python usando similitud coseno.
- `js_functions`: almacena fragmentos de JavaScript con su propia dimensión vectorial y métrica.

## Filtrado de Metadatos: Precisión que Encuentra Semántica

La búsqueda vectorial encuentra elementos semánticamente similares, pero a veces necesitas restringir resultados por contexto. Aquí es donde el **filtrado de metadatos** brilla.

### ¿Por qué Combinar Filtrado con Búsqueda Vectorial?

Considera una herramienta de búsqueda de código que indexa funciones tanto de Python como de JavaScript. La función `get_user_by_id` podría describirse de manera similar en ambos lenguajes, produciendo vectores casi idénticos. Sin filtrado, una búsqueda de esta función podría devolver resultados de ambos lenguajes.

Al añadir un filtro como `payload.language == "python"`, restringes los resultados solo al código Python, mejorando la relevancia.

### Cómo Funciona

Tu consulta incluye tanto el vector como un objeto filtro que especifica las restricciones de metadatos:

```json
{
  "vector": [0.12, -0.87, ...],
  "filter": {"language": "python", "module": "auth"}
}
```

La base de datos primero aplica el filtro para reducir los candidatos, luego realiza la búsqueda de similitud vectorial dentro de ese subconjunto.