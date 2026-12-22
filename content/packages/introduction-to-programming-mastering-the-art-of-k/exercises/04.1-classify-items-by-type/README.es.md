---
readingTime:
  minutes: 1.644
  words: 411
fkglResult: 8.8
---

# 04.1 Clasificar por tipo

Imagina que tienes una colección mezclada de cosas: números, palabras y valores verdadero/falso. Así como ordenar tu despensa en latas, especias y frutas te ayuda a encontrar rápido lo que necesitas, clasificar los datos por tipo ayuda a la computadora a entender y procesar la información correctamente.

## Asignar datos de distintos tipos a variables

Aquí tienes algunos ejemplos de variables con distintos tipos de datos:

```python
age = 25          # Entero: número entero que representa la edad
name = "Alice"   # Texto (string): secuencia de caracteres para un nombre
height = 5.7      # Decimal (float): número con decimales para la altura en pies
isStudent = True  # Booleano: valor verdadero o falso
```

## Práctica: agrupa estos elementos por tipo

Observa los siguientes elementos:

```
42, "hello", False, 3.14, "2024", 0
```

Vamos a clasificarlos paso a paso:

- **Paso 1: Enteros** (números enteros sin decimales)
  - Elementos: 42, 0

- **Paso 2: Decimales** (números con decimales)
  - Elemento: 3.14

- **Paso 3: Textos (strings)** (texto entre comillas)
  - Elementos: "hello", "2024"

- **Paso 4: Booleanos** (valores verdadero o falso)
  - Elemento: False

## Cómo comprobar los tipos en Python

Puedes usar Python para comprobar el tipo de cada elemento:

```python
items = [42, "hello", False, 3.14, "2024", 0]
for item in items:
    print(f"{item} es de tipo {type(item).__name__}")
```

Esto mostrará el tipo de cada elemento y te ayudará a entender cómo ve tus datos la computadora.

## Una analogía del mundo real

Piensa en Instagram:

- Las edades de los usuarios se guardan como **enteros** para calcular el contenido según la edad.
- Los nombres de usuario se guardan como **textos (strings)** para mostrarlos.
- El estado de la cuenta (activa/inactiva) se guarda como **booleano**.

Esta clasificación ayuda a Instagram a manejar los datos de forma eficiente y correcta.

## ¡Tu turno!

Crea tu propia lista de elementos mezclados. Escribe pseudocódigo para clasificarlos por tipo. Este ejercicio te ayudará a practicar cómo las máquinas entienden y organizan los datos.

### Pregunta abierta

¿Por qué es importante clasificar los datos en distintos tipos al programar? Explícalo con tus palabras.

```question eval="La persona debe explicar por qué es importante clasificar los datos por tipo al programar, centrándose en la claridad, la corrección y en cómo la máquina entiende la información."
CORRECT: Clasificar los datos por tipo ayuda a la computadora a entender cómo procesar correctamente cada dato.
CORRECT: Asegura que las operaciones con los datos se hagan bien y evita errores.
CORRECT: Clasificar los tipos de datos hace que las instrucciones sean claras y precisas para la máquina.
INCORRECT: Clasificar los datos por tipo solo sirve para que el programa se vea bonito.
INCORRECT: No es importante porque las computadoras pueden adivinar el tipo de dato.
```





