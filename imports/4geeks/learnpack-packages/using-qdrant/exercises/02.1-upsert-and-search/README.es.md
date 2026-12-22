# 02.1 Upsert y Búsqueda

## Construyendo tu primera capa de almacenamiento y búsqueda Qdrant en Python

¡Vamos a poner en práctica tus conocimientos de Qdrant! En esta lección, aprenderás cómo crear un cliente Qdrant en memoria, configurar una colección, insertar (upsert) puntos con vectores y metadatos, e implementar una función de búsqueda que recupere los resultados más relevantes.

### ¿Por qué en memoria?
Usar un cliente Qdrant en memoria es perfecto para pruebas y desarrollo porque no requiere configuración externa y se limpia automáticamente cuando tu programa termina.

![GENERANDO: Ilustración conceptual que muestra un cliente Qdrant conectado a una base de datos en memoria, creando una colección llamada "knowledge_base" con tamaño de vector 4 y distancia coseno. La colección contiene puntos, cada uno con un ID, un vector de 4 dimensiones y una carga útil con metadatos como el título. Una flecha muestra un vector de consulta entrando a la colección, y las cargas útiles de los puntos más cercanos top-K siendo devueltas como resultados de búsqueda. La ilustración usa cajas y flechas codificadas por colores para representar componentes y flujo de datos claramente.](/.learn/assets/mo0sq1sgfhj)

---

### Paso 1: Crear un cliente Qdrant en memoria

Comienza importando las clases necesarias y creando un cliente que exista solo durante la ejecución de tu script.

```python
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct

# Crear un cliente Qdrant en memoria
client = QdrantClient(":memory:")
```

---

### Paso 2: Crear una colección

Crea una colección llamada **knowledge_base** con vectores de tamaño 4 y usando la métrica de distancia coseno. Esto coincide con la dimensión de nuestros vectores de ejemplo.

```python
client.create_collection(
    collection_name="knowledge_base",
    vectors_config=VectorParams(size=4, distance=Distance.COSINE),
)
```

---

### Paso 3: Preparar e insertar (upsert) puntos

Tenemos una lista de documentos, cada uno con un ID, un vector de 4 dimensiones y una carga útil que contiene metadatos como el título.

```python
DOCUMENTS = [
    {"id": 1, "vector": [0.1, 0.8, 0.3, 0.5], "payload": {"title": "Intro to RAG"}},
    {"id": 2, "vector": [0.9, 0.1, 0.7, 0.2], "payload": {"title": "SQL Basics"}},
    {"id": 3, "vector": [0.2, 0.7, 0.4, 0.6], "payload": {"title": "Vector Search"}},
    {"id": 4, "vector": [0.8, 0.2, 0.6, 0.3], "payload": {"title": "Neural Networks"}},
]

points = [
    PointStruct(id=doc["id"], vector=doc["vector"], payload=doc["payload"])
    for doc in DOCUMENTS
]

client.upsert(collection_name="knowledge_base", points=points)
```

Esta operación inserta o actualiza puntos en la colección.

---

### Paso 4: Implementar una función de búsqueda

Crea una función que tome un vector de consulta y devuelva las cargas útiles de los puntos más similares top-K.

```python
def search(client, query_vector, top_k):
    results = client.search(
        collection_name="knowledge_base",
        query_vector=query_vector,
        limit=top_k,
    )
    return [hit.payload for hit in results]
```

---

### Paso 5: Probar tu búsqueda

Prueba buscando con un vector cercano a algunos de los puntos almacenados y recupera los 2 mejores resultados.

```python
print(search(client, [0.1, 0.9, 0.2, 0.4], top_k=2))
```

Salida esperada:

```python
[{'title': 'Intro to RAG'}, {'title': 'Vector Search'}]
```

---

Prueba cambiando el vector de consulta o el número de resultados (top_k) para ver cómo varían los resultados de la búsqueda: los resultados cambian a medida que los vectores se acercan o alejan entre sí en el espacio de alta dimensión.

Esta lección construye la base para almacenar y recuperar datos semánticos de manera eficiente.