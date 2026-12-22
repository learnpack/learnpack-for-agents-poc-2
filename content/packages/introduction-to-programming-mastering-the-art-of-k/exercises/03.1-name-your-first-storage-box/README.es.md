---
readingTime:
  minutes: 1.784
  words: 446
fkglResult: 8.29
---

# 03.1 Nombrar tu primera variable

Imagina que estás configurando tu perfil en una red social. Necesitas guardar tu foto de perfil, tu mensaje de estado y tu nombre de usuario. Cada dato necesita una etiqueta clara para que la aplicación sepa qué es. En programación, estos contenedores etiquetados se llaman **variables**, y las etiquetas son sus **nombres**.

## Cómo nombrar una variable

Elegir un buen nombre para una variable es como ponerle una etiqueta clara a la información de tu perfil. Aquí tienes algunos consejos sencillos que sirven para cualquier lenguaje de programación:

- **Usa nombres descriptivos** que expliquen claramente qué guarda la variable, como `profile_picture` o `status_message`, en lugar de nombres vagos como `x` o `data`.
- **Evita los espacios** en los nombres de variables, porque la mayoría de los lenguajes de programación no los permiten. Usa guiones bajos, guiones o mayúsculas para separar palabras, según las convenciones del lenguaje.
- **No uses palabras reservadas** (palabras especiales que el lenguaje de programación usa para sus propios fines, como `if`, `for` o `return`). Estas palabras tienen significados específicos y no se pueden usar como nombres de variables.

```pseudocode
status_message = "¡Aprendiendo a programar!"
```  

**Nota:** Cada lenguaje de programación tiene sus propias convenciones de nombres (reglas sobre cómo escribir los nombres de las variables). En este curso usaremos una sintaxis de pseudocódigo sencilla y fácil de entender. Más adelante aprenderás las convenciones de nombres específicas de JavaScript y otros lenguajes.

## Recuerda: asignar valores

Como aprendiste en la lección anterior, a las variables se les asignan valores usando `=`. Por ejemplo:

```pseudocode
username = "@codelearner"
```

La variable `username` ahora guarda el texto (string) "@codelearner".

## Distintos tipos de datos que puedes guardar

Las variables pueden guardar muchos tipos de información:

- Números: `age = 25`
- Valores verdadero/falso: `is_logged_in = true`
- Palabras o texto: `status_message = "¡Aprendiendo a programar!"`

Exploraremos estos distintos tipos con más detalle más adelante en el curso.

## ¡Hora de practicar!

Intenta crear variables para cosas que podrías usar en una aplicación de red social. Por ejemplo:

```pseudocode
profile_picture = "sunset_beach.jpg"
followers_count = 1500
is_verified = true
```

Así practicas cómo nombrar tus variables con claridad y guardar en ellas la información correcta.

## Por qué esto importa

Nombrar y asignar variables con claridad ayuda a tu programa a llevar el control de la información fácilmente, igual que un perfil bien organizado donde cada dato tiene una etiqueta clara.

---

### Tu turno: explícalo con tus palabras

¿Qué hace que un nombre de variable sea bueno? Explica qué tienes en cuenta al nombrar una variable.
```question eval="Busca explicaciones que mencionen nombres descriptivos, evitar los espacios, no usar palabras reservadas o usar nombres claros y con significado. Las respuestas deben reflejar que se entienden las buenas prácticas para nombrar variables."
CORRECT: Un buen nombre de variable es descriptivo y explica claramente qué información guarda, como usar 'profile_picture' en lugar de 'x'.
CORRECT: Los buenos nombres de variables son descriptivos, no tienen espacios y no usan palabras que el lenguaje de programación reserva para su propio uso.
CORRECT: Un buen nombre de variable describe claramente lo que contiene, y eso hace que el código sea más fácil de leer y entender.
INCORRECT: Un buen nombre de variable puede ser cualquier palabra o letra al azar.
INCORRECT: Los nombres de variables deben ser lo más cortos posible, aunque no describan lo que guardan.
CORRECT: Los buenos nombres de variables son claros y descriptivos, ayudan a otras personas a entender tu código y siguen las reglas del lenguaje de programación.
```

Sigue practicando cómo nombrar tus variables con claridad y asignarles valores. ¡Esta habilidad es la base para organizar la información en cualquier programa!