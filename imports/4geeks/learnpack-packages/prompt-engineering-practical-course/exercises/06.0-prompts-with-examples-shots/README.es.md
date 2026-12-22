---
tiempoDeLectura:
  minutos: 3.624
  palabras: 906
fkglResultado: 8.02
---

# `06.0` - Prompts con Ejemplos (Shots)

¡Hola, ingenieros de prompts! En las últimas lecciones, hemos explorado cómo estructurar prompts usando delimitadores y cómo pedirle a la IA que asuma roles específicos. Ahora, vamos a llevar tus habilidades al siguiente nivel aprendiendo a guiar a la IA con ejemplos. Esta técnica, a menudo llamada "shots", ayuda a la IA a entender exactamente lo que buscas mostrándole el tipo de salida que esperas. ¿Listo para sumergirte en el prompting zero-shot, one-shot y few-shot? ¡Vamos allá!

## ¿Qué son los "Shots" en el Prompting?

En la ingeniería de prompts, los "shots" se refieren a los ejemplos que incluyes en tu prompt para guiar la respuesta de la IA. Estos ejemplos actúan como un plano, mostrando a la IA el estilo, formato o tono que deseas. Hay tres tipos principales:

- **Zero-Shot Prompting**: No se proporcionan ejemplos. Simplemente describes lo que quieres, confiando en el conocimiento previo de la IA. Por ejemplo, "Escribe un haiku sobre la naturaleza". La IA adivina en base a su entrenamiento.
- **One-Shot Prompting**: Proporcionas un solo ejemplo del par entrada-salida deseado. Esto le da a la IA una pista clara de lo que buscas.
- **Few-Shot Prompting**: Incluyes varios ejemplos (usualmente de 2 a 5) para demostrar un patrón o estilo. Esto es especialmente útil para tareas complejas o cuando quieres consistencia.

Incluir ejemplos ayuda a la IA a imitar el estilo o formato deseado, haciendo que las respuestas sean más precisas y adaptadas a tus necesidades. ¡Veamos cómo funciona esto en la práctica!

## 📋 Por Qué Importan los Ejemplos

Los modelos de IA aprenden de patrones, y proporcionar ejemplos en tu prompt es como darles una lección rápida sobre lo que quieres. Ya sea para igualar un tono específico, dar formato al texto de cierta manera o resolver un problema con un estilo particular, los ejemplos reducen la incertidumbre. Son especialmente poderosos cuando la tarea es matizada o cuando el zero-shot prompting no da en el clavo.

Piénsalo como enseñar a un amigo a cocinar un plato: describir la receta (zero-shot) puede funcionar, pero mostrarle una foto del plato terminado (one-shot) o cocinarlo juntos varias veces (few-shot) hace que el resultado se acerque mucho más a lo que imaginabas.

## 🛠️ Actividad Práctica: Entendiendo los Tipos de Shot

Desglosemos cómo funciona cada tipo de prompting con una tarea sencilla: escribir descripciones de productos. Sigue el proceso y observa cómo mejora la salida de la IA con los ejemplos. Puedes probar estos prompts tú mismo más adelante, pero por ahora, analicemos la estructura.

### Paso 1: Zero-Shot Prompting (Sin Ejemplos)

**Prompt**: "Escribe una breve descripción de producto para una botella de agua reutilizable."

**Resultado Esperado**: La IA probablemente escribirá una descripción genérica basada en su entrenamiento, como: "Esta botella de agua reutilizable es perfecta para mantenerte hidratado en movimiento. Fabricada con materiales duraderos, mantiene tus bebidas frías durante horas." Está bien, pero puede que no coincida con un tono o estilo específico que buscas.

**Por Qué Funciona**: Zero-shot depende completamente del conocimiento incorporado de la IA. Es rápido, pero puede ser impredecible para tareas especializadas.

### Paso 2: One-Shot Prompting (Un Solo Ejemplo)

**Prompt**: "Escribe una breve descripción de producto para una botella de agua reutilizable. Aquí tienes un ejemplo para un producto similar:  
- Taza de café: ‘Disfruta de manera sostenible con esta taza ecológica, fabricada en bambú y diseñada para mantener tu café caliente durante horas. ¡Perfecta para viajeros conscientes del medio ambiente!’  
Ahora escribe una descripción para la botella de agua en un tono ecológico similar."

**Resultado Esperado**: La IA probablemente adoptará el tono ecológico del ejemplo, produciendo algo como: "Mantente hidratado con esta botella de agua ecológica, hecha de materiales reciclados para mantener tus bebidas frías todo el día. ¡Ideal para aventureros comprometidos con el medio ambiente!"

**Por Qué Funciona**: Un ejemplo le da a la IA un punto de referencia claro para el tono y el estilo, mejorando la relevancia respecto al zero-shot.

### Paso 3: Few-Shot Prompting (Varios Ejemplos)

**Prompt**: "Escribe una breve descripción de producto para una botella de agua reutilizable. Aquí tienes algunos ejemplos del estilo que busco:  
- Taza de café: ‘Disfruta de manera sostenible con esta taza ecológica, fabricada en bambú y diseñada para mantener tu café caliente durante horas. ¡Perfecta para viajeros conscientes del medio ambiente!’  
- Lonchera: ‘Empaca de forma ecológica con esta lonchera sostenible, hecha de plástico reciclado. Mantén tus comidas frescas mientras cuidas el planeta—¡bocado a bocado!’  
- Bolsa tote: ‘Lleva con conciencia usando esta bolsa tote ecológica, tejida con algodón orgánico. ¡Estilosa, resistente y amable con la tierra!’  
Ahora escribe una descripción para la botella de agua en el mismo estilo ecológico y directo."

**Resultado Esperado**: La IA seguirá de cerca el patrón, probablemente escribiendo: "Hidrátate responsablemente con esta botella de agua ecológica, fabricada con materiales reciclados para mantener tus bebidas frías durante horas. ¡Imprescindible para exploradores amantes del planeta!"

**Por Qué Funciona**: Varios ejemplos refuerzan el patrón, ayudando a la IA a captar el tono, la estructura y los temas clave de forma consistente.

## 💡 Idea Clave

Usar ejemplos en tus prompts—ya sea uno o varios—puede mejorar drásticamente la capacidad de la IA para entregarte lo que buscas. Zero-shot es ideal para tareas rápidas y simples, pero cuando la precisión importa, los métodos one-shot y few-shot son tus mejores aliados. Cuanto más específicos y relevantes sean tus ejemplos, mejor podrá la IA imitar la salida deseada.

## Cierre y Reflexión

¡Excelente trabajo explorando el poder de los ejemplos en el prompting! Has aprendido cómo las técnicas zero-shot, one-shot y few-shot pueden moldear las respuestas de la IA para que se ajusten a tu visión. Tómate un momento para pensar: ¿Cómo podrías usar ejemplos en una tarea del mundo real, como escribir correos electrónicos o crear contenido? En la próxima lección, tendrás práctica directa creando tu propio prompt few-shot. Sigue así—¡lo estás haciendo genial!