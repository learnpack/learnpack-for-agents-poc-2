# 02.1 Estrategias de Embedding según Caso de Uso

En los sistemas de Generación Aumentada por Recuperación (RAG), elegir la **estrategia de embedding** adecuada es crucial para una recuperación efectiva y la satisfacción del usuario. Diferentes casos de uso requieren distintos enfoques para fragmentar documentos y seleccionar modelos de embedding. Exploremos cuatro escenarios comunes y cómo adaptar tu estrategia para cada uno.

![GENERANDO: Ilustración conceptual que mapea cuatro casos de uso de RAG con sus enfoques de fragmentación y modelos de embedding, mostrando un chatbot interno vinculado a fragmentación por párrafos con inyección de contexto y un modelo rápido, búsqueda de productos vinculada a fragmentos cortos con atributos en la carga útil y un modelo de alta calidad, enrutamiento de tickets de soporte vinculado a tickets de un solo fragmento con un modelo optimizado para textos cortos, y recomendaciones personalizadas vinculadas a fragmentos de tamaño fijo y historial de usuario agregado con embeddings específicos de dominio. Flechas codificadas por colores indican compensaciones entre tamaño del modelo, latencia y calidad de recuperación, con anotaciones que explican cada relación.](/.learn/assets/h2rxvujbryu)

---

## 1. Chatbot Interno o Base de Conocimiento

- **Qué embeder:** Párrafos del documento junto con títulos de sección para preservar el contexto.
- **Enfoque de fragmentación:** Fragmentación a nivel de párrafo con **inyección de contexto** (agregar títulos de sección o encabezados del documento a los fragmentos).
- **Modelo sugerido:** `all-MiniLM-L6-v2` — un modelo rápido y de propósito general que equilibra velocidad y calidad.

**Ejemplo:** Una wiki corporativa con documentos de políticas se beneficia de fragmentos de párrafos enriquecidos con títulos de sección. Esto permite una recuperación precisa sin incurrir en alta latencia.

---

## 2. Búsqueda Semántica de Productos o Catálogo

- **Qué embeder:** Nombres de productos, descripciones y atributos.
- **Enfoque de fragmentación:** Fragmentos cortos (1–3 oraciones) con atributos estructurados almacenados como filtros en la carga útil.
- **Modelo sugerido:** `text-embedding-3-small` (OpenAI) — mayor calidad para búsquedas precisas.

**Ejemplo:** Un sitio de comercio electrónico embedea "Zapatillas de correr de cuero azul, parte superior de malla transpirable" como un fragmento. La carga útil incluye `{ "category": "calzado", "brand": "Nike", "price_range": "medio", "in_stock": true }`. Los usuarios pueden combinar búsqueda semántica con filtros de atributos como marca y precio.

---

## 3. Enrutamiento de Tickets de Soporte al Cliente

- **Qué embeder:** Texto completo del ticket de soporte más la categoría de resolución.
- **Enfoque de fragmentación:** Cada ticket como un solo fragmento (los tickets son cortos).
- **Modelo sugerido:** `paraphrase-MiniLM-L6-v2` — optimizado para textos cortos.

**Ejemplo:** Un ticket sobre "cargos dobles" se embedea y se compara con tickets anteriores resueltos por el equipo de facturación, permitiendo el enrutamiento automático.

---

## 4. Recomendaciones Personalizadas

- **Qué embeder:** Descripciones de ítems como fragmentos de tamaño fijo e historial de interacción del usuario agregado.
- **Enfoque de fragmentación:** Fragmentos de tamaño fijo para ítems; historial del usuario embebido por separado.
- **Modelo sugerido:** `text-embedding-ada-002` o modelos específicos de dominio que capturan preferencias matizadas.

**Ejemplo:** Spotify embedea metadatos de canciones e historial de escucha del usuario para recomendar pistas adaptadas a gustos individuales.

---

## Equilibrando Tamaño del Modelo, Latencia y Calidad de Recuperación

- **Modelos Pequeños/Rápidos** (p. ej., `all-MiniLM-L6-v2`, 384 dimensiones): Baja latencia y costo, adecuados para herramientas internas de alto volumen.
- **Modelos de Tamaño Medio** (p. ej., `text-embedding-3-small`, 1536 dimensiones): Mayor calidad, costo moderado, ideales para aplicaciones orientadas al cliente.
- **Modelos Grandes/Multilingües** (p. ej., `multilingual-e5-large`): Necesarios para bases de conocimiento multilingües, con mayor costo y latencia.

**Principio clave:** Diseña siempre tu fragmentación y esquema de carga útil juntos para maximizar la efectividad de la recuperación.

Al comprender estas estrategias de embedding y sus compensaciones, puedes adaptar tu pipeline RAG a tu caso de uso específico, equilibrando velocidad, costo y calidad de recuperación de manera efectiva.