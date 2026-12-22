# 02.0 Medición de la Calidad de RAG

Entender qué tan bien funciona tu canal de Generación Aumentada por Recuperación (RAG) es crucial para construir sistemas de IA confiables. Dos métricas esenciales te ayudan a evaluar esto: **Recall@k** y **Fidelidad**. Juntas, proporcionan una poderosa perspectiva para diagnosticar dónde tu sistema sobresale o necesita mejoras.

![GENERANDO: Ilustración conceptual que muestra dos círculos superpuestos etiquetados como "Recall@k (Calidad de Recuperación)" y "Fidelidad (Calidad de Generación)" con cuatro cuadrantes que representan combinaciones de valores altos/bajos. Flechas indican cómo un recall bajo conduce a problemas de recuperación, una fidelidad baja conduce a alucinaciones, y la superposición representa un canal RAG bien funcionando. El diagrama usa codificación de colores para diferenciar modos de falla y éxito, con anotaciones que explican cada cuadrante.](/.learn/assets/1t5cy38bs8z)

---

## ¿Qué es Recall@k?

**Recall@k** mide si el fragmento correcto del documento aparece dentro de los *k* primeros resultados recuperados para una consulta.

- Si el fragmento relevante está en los primeros *k* resultados, Recall@k = 1.
- De lo contrario, Recall@k = 0.

Por ejemplo, si estableces *k* = 5, Recall@5 verifica si el fragmento correcto está entre los primeros cinco recuperados.

**Por qué es importante:**
- Un Recall@k bajo significa que tu paso de recuperación está perdiendo la información correcta.
- Las causas incluyen mala segmentación, modelos de incrustación desalineados o filtrado insuficiente.
- No confíes ciegamente en el resultado **top-1** — el fragmento más relevante puede aparecer en la posición 2 o 3; recuperar k = 3–5 mejora la cobertura.
- Siempre establece un **umbral mínimo de puntuación de similitud** para filtrar coincidencias de baja confianza; un umbral demasiado bajo pasa fragmentos irrelevantes al LLM.

## ¿Qué es Fidelidad?

**Fidelidad** mide si la respuesta generada por el modelo de lenguaje refleja con precisión el contexto recuperado.

- Alta Fidelidad significa que la respuesta está fundamentada en los fragmentos recuperados.
- Baja Fidelidad indica que el modelo está alucinando o ignorando el contexto.

**Por qué es importante:**
- Incluso con una recuperación perfecta, un modelo puede producir respuestas incorrectas si no usa el contexto adecuadamente.

## Diagnóstico de Fallas en el Canal con Ambas Métricas

| Recall@k | Fidelidad | Interpretación | Solución Sugerida |
|----------|-----------|----------------|------------------|
| Bajo     | Bajo      | Fallo tanto en recuperación como en generación | Mejorar segmentación e incrustación; fortalecer el prompt del sistema |
| Bajo     | Alto      | Caso raro; recuperación pobre pero modelo usa bien el contexto | Enfocarse en mejoras de recuperación |
| Alto     | Bajo      | Recuperación buena pero el modelo alucina | Mejorar el prompt del sistema para reforzar el uso del contexto |
| Alto     | Alto      | Canal funcionando bien | Mantener y monitorear |

## Cómo Calcular Recall@k

1. Prepara un conjunto de prueba de preguntas con respuestas conocidas.
2. Identifica el fragmento "verdadero" que contiene la respuesta.
3. Ejecuta tu recuperación para cada pregunta.
4. Verifica si el fragmento verdadero está en los primeros *k* resultados.
5. Promedia sobre todas las preguntas para obtener Recall@k.

## Ejemplo Práctico

Imagina una pregunta: "¿Cuál es el período de reembolso para productos digitales?"

- ID del fragmento verdadero: 47
- Fragmentos recuperados: [23, 47, 91]

Como el fragmento 47 está en los primeros 3, Recall@3 = 1 para esta consulta.

Si el modelo responde "El período de reembolso es de 60 días" pero el fragmento indica "30 días", Fidelidad = 0.

Midiendo Recall@k y Fidelidad juntos, obtienes un diagnóstico preciso de dónde tu canal RAG tiene éxito y dónde necesita trabajo — recuperación, generación o ambos.