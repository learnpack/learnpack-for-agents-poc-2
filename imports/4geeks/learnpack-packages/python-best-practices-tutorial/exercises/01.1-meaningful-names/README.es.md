# Usar Nombres de Variables Significativos 🏷️

En este ejercicio, practicaremos cómo dar nombres a las variables que tengan sentido.

> "Solo hay dos cosas difíciles en Ciencias de la Computación: invalidar cachés y nombrar cosas." - Phil Karlton

## ¿Qué hace un buen nombre de variable? 🤔

Un buen nombre de variable debe:
- Decirte qué contiene la variable.
- Ser claro sin necesidad de mirar el código.
- No ser ni demasiado corto ni demasiado largo.

## Ejemplos de nombres malos vs buenos 📊

Nombres malos:

```python
x = 5  # ¿Qué representa x?
tmp = "John"  # tmp no nos dice nada.
data = [1, 2, 3]  # ¿Qué tipo de datos?
```

Nombres buenos:

```python
student_count = 5
student_name = "John"
test_scores = [1, 2, 3]
```

## Tu Tarea 📝

1. Abre `app.py` - encontrarás un programa que calcula calificaciones de estudiantes.
2. ¡Los nombres de las variables en este programa son terribles! 😱
3. Tu trabajo es:
   - Renombrar la función `p` con algo significativo.
   - Dar nombres adecuados a las variables `n`, `s`, `t`, `x` y `r`.
   - Asegurarte de que tus nombres expliquen qué hace cada variable.
   - ¡No cambies cómo funciona el programa, solo los nombres!

## Resultado Esperado 🎯

Cuando termines:
- El programa debe seguir calculando el promedio de calificaciones.
- Todas las variables deben tener nombres claros y descriptivos.
- Cualquiera que lea tu código debe entender para qué sirve cada variable.

## Pistas 💡

- Piensa en qué representa cada variable.
- Usa nombres que describan los datos que contienen.
- Sigue el estilo de nombres en `snake_case` de Python.

## Valida tu conocimiento 🤓

1. ¿Por qué los nombres de una sola letra suelen ser una mala elección?

    - [x] No proporcionan ninguna información sobre qué representa la variable.
    - [ ] Usan demasiada memoria en la computadora.
    - [ ] Son más difíciles de escribir.
    - [ ] A Python no le gustan los nombres de una sola letra.

2. ¿Cuál de estos es el mejor nombre para una variable que almacena la calificación de un estudiante?

    - [ ] x
    - [ ] temp
    - [x] test_score
    - [ ] ts

3. ¿Qué deberías nombrar a una variable que representa el número total de estudiantes en una clase?

    - [ ] total_num
    - [x] total_students
    - [ ] students_total
    - [ ] num_total_students

4. ¿Cuál de estos es el mejor nombre de variable booleana para indicar si un estudiante aprobó una prueba?

    - [ ] flag
    - [x] has_passed
    - [ ] pass_status
    - [ ] student_passed

¿Listo para hacer este código más claro? ¡Vamos! 🚀