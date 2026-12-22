---
readingTime:
  minutes: 0.46
  words: 114
fkglResult: 9.4
---

# 02.1 Definiendo una Herramienta

Tu servidor de catálogo necesita una forma para que un agente encuentre productos por nombre, así que en este desafío implementarás la herramienta `search_products` que permite esa búsqueda.

**Tu tarea:** completa la herramienta `search_products` en `app.py` para que busque en el catálogo de productos por nombre.

- Compara la `query` con el `name` de cada producto usando una coincidencia de **subcadena sin distinguir mayúsculas o minúsculas**.
- Devuelve cada producto cuyo nombre contenga la consulta, como diccionarios completos de producto (cada uno tiene un `id`, un `name` y un `price`).
- Devuelve una **lista vacía** cuando no haya coincidencias.

**Resultado esperado:** buscar "phone" devuelve todos los productos cuyo nombre incluya "phone" sin importar la capitalización, mientras que una consulta que no coincida con nada devuelve `[]`.