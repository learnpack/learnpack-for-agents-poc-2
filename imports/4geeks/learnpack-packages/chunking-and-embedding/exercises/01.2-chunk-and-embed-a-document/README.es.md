# 01.2 Dividir y Embedir un Documento

En esta lección, pondrás la teoría en práctica implementando dos funciones esenciales para una canalización de Generación Aumentada por Recuperación (RAG): **dividir** un documento con solapamiento y **embedir** cada fragmento.

## ¿Por qué Dividir y Embedir?

Los documentos sin procesar suelen ser demasiado grandes para embedirlos completos. Dividir separa el texto en partes manejables, y embedir convierte cada parte en un vector numérico que captura su significado. Los fragmentos solapados ayudan a preservar el contexto en los límites.

## La Tarea

Vas a implementar:

- `chunk_document(text, chunk_size, overlap)`: Divide el texto de entrada en fragmentos de como máximo `chunk_size` caracteres, con `overlap` caracteres repetidos entre fragmentos adyacentes.
- `ingest(text, chunk_size, overlap)`: Usa `chunk_document` para dividir el texto, luego embedir cada fragmento usando la función proporcionada `embed(text)`, retornando una lista de diccionarios con cada fragmento y su vector.

## Función de Embedding Proporcionada

```python
# Función de embedding simulada que imita un modelo real

def embed(text):
    # Retorna un vector determinista de 4 dimensiones para cualquier cadena de entrada
    h = hash(text) % 1000
    return [h / 1000, (h * 3 % 1000) / 1000, (h * 7 % 1000) / 1000, (h * 11 % 1000) / 1000]
```

Esta función retorna un vector de longitud fija que representa el contenido semántico del fragmento de texto.

## Implementación de Ejemplo

```python
def chunk_document(text, chunk_size, overlap):
    chunks = []
    start = 0
    text_length = len(text)

    while start < text_length:
        end = start + chunk_size
        chunk = text[start:end]
        chunks.append(chunk)
        start += chunk_size - overlap

    return chunks

def ingest(text, chunk_size, overlap):
    chunks = chunk_document(text, chunk_size, overlap)
    embedded_chunks = [{"chunk": chunk, "vector": embed(chunk)} for chunk in chunks]
    return embedded_chunks

# Uso de ejemplo
sample_text = "Hola mundo. Este es un documento de prueba para demostrar la división y embedding."
result = ingest(sample_text, chunk_size=20, overlap=5)

for item in result:
    print(f"Fragmento: '{item['chunk']}' -> Vector: {item['vector']}")
```

### ¿Qué sucede aquí?
- El texto se divide en fragmentos de hasta 20 caracteres.
- Cada fragmento se solapa con el anterior en 5 caracteres para mantener el contexto.
- Cada fragmento se embed en un vector de 4 dimensiones.

## ¿Por qué Solapamiento?
El solapamiento asegura que la información importante cerca de los límites de los fragmentos no se pierda ni se divida de forma incómoda, mejorando la calidad de la recuperación.