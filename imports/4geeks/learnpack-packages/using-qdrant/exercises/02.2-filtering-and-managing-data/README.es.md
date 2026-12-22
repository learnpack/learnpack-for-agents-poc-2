# 02.2 Filtrado y Gestión de Datos

## Dominando el Filtrado de Payloads, Actualizaciones y Eliminaciones en Qdrant

Cuando trabajas con una base de datos vectorial como Qdrant, gestionar tus datos con precisión es crucial. Más allá de almacenar y buscar vectores, a menudo necesitas **filtrar los resultados de búsqueda** por metadatos, **actualizar payloads** para mantener la información actualizada y **eliminar puntos** que ya no son relevantes.

### Filtrado de Resultados de Búsqueda por Payload

Qdrant te permite filtrar los resultados de búsqueda basándote en el **payload** — los metadatos adjuntos a cada punto. Esto se hace usando las clases `Filter` y `FieldCondition`.

Por ejemplo, para buscar solo documentos en inglés, creas un filtro así:

```python
from qdrant_client.models import Filter, FieldCondition, MatchValue

filter_en = Filter(must=[FieldCondition(key="language", match=MatchValue(value="en"))])
```

Luego, pasa este filtro al parámetro `query_filter` del método `search`:

```python
results = client.search(
    collection_name="knowledge_base",
    query_vector=query_vector,
    query_filter=filter_en,
    limit=top_k,
)
payloads = [hit.payload for hit in results]
```

Esto devuelve solo los puntos cuyo campo `language` del payload coincide con "en".

### Actualización de Payloads

A veces, necesitas actualizar los metadatos de un punto sin cambiar su vector. Usa el método `set_payload` para sobrescribir el payload de un ID de punto específico:

```python
client.set_payload(
    collection_name="knowledge_base",
    payload={"title": "Título Actualizado", "language": "en"},
    points=[point_id],
)
```

Esto es útil para corregir metadatos o agregar nuevos campos dinámicamente.

### Eliminación de Puntos

Para eliminar un punto y su vector de la colección, usa el método `delete` con el ID del punto:

```python
client.delete(
    collection_name="knowledge_base",
    points_selector=[point_id],
)
```

Esta operación elimina el punto de forma permanente.

---

### Analogía en el Mundo Real

Piensa en estas operaciones como gestionar publicaciones en una plataforma de redes sociales:

- **Filtrado** es como mostrar publicaciones solo en un idioma o tema específico.
- **Actualizar payloads** es como editar la descripción o etiquetas de la publicación.
- **Eliminar puntos** es como borrar una publicación por completo.

Dominar estas habilidades te prepara para construir aplicaciones robustas de búsqueda semántica en el mundo real con Qdrant.