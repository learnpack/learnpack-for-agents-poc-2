---
readingTime:
  minutes: 1.54
  words: 385
fkglResult: 11.26
---

# 02.0 Construyendo un RAG Fiable

Construir un sistema de Generación Aumentada por Recuperación (RAG) fiable es como afinar un instrumento finamente elaborado: cada detalle importa para producir respuestas claras y confiables. En esta lección, aprenderás **cuatro prácticas esenciales** que transforman una canalización básica de RAG en un asistente de IA confiable.

---

## 1. Permite que el LLM Sintetice Múltiples Fragmentos

En lugar de elegir un solo fragmento de documento "mejor", permite que el modelo de lenguaje **sintetice información de múltiples fragmentos recuperados**. El LLM sobresale combinando piezas de información para formar una respuesta coherente y precisa.

**Por qué es importante:** Seleccionar manualmente un fragmento corre el riesgo de perder contexto importante. La capacidad de razonamiento del modelo es tu activo.

**Ejemplo:** Si tres fragmentos contienen detalles parciales sobre una característica de un producto, el LLM puede fusionarlos en una respuesta completa.

---

## 2. Escribe Prompts de Sistema Efectivos

Incluye siempre **instrucciones explícitas** en el prompt del sistema que guíen al LLM sobre cómo usar el contexto recuperado.

**Instrucciones clave a incluir:**
- Usa solo el contexto proporcionado para responder.
- Cita qué fragmento respalda tu respuesta.
- Si el contexto no tiene la respuesta, di "No lo sé."

**Ejemplo de prompt de sistema:**

```text
Eres un asistente de soporte de producto. Responde usando solo el contexto recuperado a continuación. No uses información de tus datos de entrenamiento. Si el contexto no responde la pregunta, responde con: "No pude encontrar información sobre eso en nuestra documentación." Siempre indica qué sección del documento respalda tu respuesta.
```

Esta claridad reduce las alucinaciones y genera confianza en el usuario.

---

## 3. Controla la Cantidad y Calidad de Fragmentos

Mantén el número de fragmentos **bajo y enfocado** para evitar el problema de "perderse en el medio", donde la información relevante queda enterrada en una ventana de contexto larga.

**Consejos:**
- Prioriza fragmentos de alta calidad y semánticamente ricos.
- Evita saturar al LLM con demasiados fragmentos.

**Ejemplo:** Un chatbot de comercio electrónico que recupera 15 fragmentos de descripción de producto podría perder el precio actualizado si está enterrado en el medio. Reducir a 4 fragmentos bien seleccionados mejora la precisión.

---

## 4. Indica al LLM el Comportamiento en Caso de Fallback

Indica al modelo que **admita cuando no sabe** en lugar de adivinar o alucinar.

**Por qué:** Cuando la recuperación no devuelve contexto útil, el comportamiento predeterminado del LLM es generar respuestas plausibles pero potencialmente incorrectas.

**Ejemplo de instrucción:** "Si el contexto no contiene la respuesta, di 'No lo sé.'"

Esta honestidad mejora la fiabilidad y la confianza del usuario.

---

## Integrándolo Todo

Estas mejores prácticas cambian tu enfoque de simplemente alimentar datos al modelo, a **orquestar un diálogo entre recuperación y generación** que prioriza la precisión y la confiabilidad.

Al dominar estas, aseguras que tu sistema RAG respete los límites de su conocimiento y comunique claramente cuando las respuestas no están disponibles.