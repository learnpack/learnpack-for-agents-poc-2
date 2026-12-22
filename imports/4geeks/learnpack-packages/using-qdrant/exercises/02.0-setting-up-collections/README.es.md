# 02.0 Configuración de Colecciones

## Conectando a Qdrant y Creando Tu Primera Colección

Configurar tus colecciones en Qdrant con el **tamaño de vector** y la **métrica de distancia** correctos es más que un paso técnico: es la base que asegura que tu búsqueda semántica sea precisa y eficiente. Ahora que entiendes los conceptos clave de colecciones, puntos, vectores y cargas útiles, es momento de poner ese conocimiento en práctica.

![GENERANDO: Diagrama técnico que muestra un cliente Qdrant conectándose a un servidor Qdrant, creando una colección llamada "my_collection" con tamaño de vector 768 y métrica de distancia coseno. La colección se representa como un contenedor que contiene puntos, cada uno con un vector y carga útil. Flechas indican el flujo desde los comandos del cliente hasta la creación y almacenamiento de la colección. Las etiquetas resaltan el tamaño del vector, la métrica de distancia y el nombre de la colección, ilustrando claramente el proceso de configuración.](/.learn/assets/ugkkpsmqy3t)

### Conectando a una Instancia de Qdrant

Para comenzar a trabajar con Qdrant, necesitas conectar tu aplicación Python a una instancia de Qdrant en ejecución. Esto puede ser un servidor local, una instancia alojada en la nube o un cliente en memoria para pruebas.

```python
from qdrant_client import QdrantClient

# Conectar a un servidor Qdrant local que corre en el puerto por defecto 6333
client = QdrantClient(host="localhost", port=6333)

# O crear un cliente en memoria para propósitos de prueba
# client = QdrantClient(":memory:")
```

### Creando una Colección

Una **colección** en Qdrant es un contenedor para puntos que comparten la misma dimensión vectorial y métrica de distancia. Al crear una colección, debes especificar:

- **size**: La dimensión de los vectores que almacenarás (por ejemplo, 768 para muchas incrustaciones de texto).
- **distance**: La métrica usada para medir la similitud entre vectores.

Ejemplo de creación de una colección:

```python
from qdrant_client.models import VectorParams, Distance

client.create_collection(
    collection_name="my_collection",
    vectors_config=VectorParams(size=768, distance=Distance.COSINE),
)
```

### Elegir la Métrica de Distancia Correcta

La **métrica de distancia** determina cómo Qdrant mide la similitud entre vectores. Elegir la métrica correcta es crucial para obtener resultados de búsqueda significativos.

- **Coseno**: Mide el ángulo entre vectores, enfocándose en la dirección más que en la magnitud. Esta es la opción más común para incrustaciones de texto.
- **Producto Punto**: Considera tanto la dirección como la magnitud, útil cuando la longitud del vector codifica confianza o relevancia.
- **Euclidiana**: Mide la distancia en línea recta, usada frecuentemente para incrustaciones de imágenes o audio entrenadas con pérdida L2.

**Consejo:** Siempre revisa la documentación de tu modelo de incrustación para saber con qué métrica de distancia fue entrenado.

### Verificar y Gestionar Colecciones

Antes de crear una colección, es buena práctica verificar si ya existe para evitar errores:

```python
if not client.collection_exists("my_collection"):
    client.create_collection(
        collection_name="my_collection",
        vectors_config=VectorParams(size=768, distance=Distance.COSINE),
    )
```

Si necesitas eliminar una colección (ten en cuenta que esto es irreversible y elimina todos los puntos almacenados):

```python
client.delete_collection("my_collection")
```

### Por Qué Es Importante Hacerlo Bien

- El **tamaño del vector** debe coincidir exactamente con la dimensión de salida de tu modelo de incrustación. Las discrepancias causan errores al insertar puntos.
- La **métrica de distancia** afecta la precisión y relevancia de la búsqueda.
- Las colecciones son inmutables en estos parámetros; cambiarlos requiere recrear la colección.

Con tus colecciones correctamente configuradas, estás listo para comenzar a llenarlas con datos y realizar búsquedas semánticas.