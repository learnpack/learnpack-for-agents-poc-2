---
readingTime:
  minutes: 1.86
  words: 465
fkglResult: 8.59
---

# 05.2 Probar tu plan de decisiones

En programación, es importante no solo planear para los casos habituales, sino también prepararte para sorpresas y situaciones inesperadas. Esta lección te ayudará a aprender a ajustar tus planes de decisiones para manejar estos **casos límite** de forma efectiva.

## Manejar situaciones inesperadas en pseudocódigo

Imagina que planeaste llevar un paraguas solo si llueve. Pero ¿qué pasa si el clima cambia de repente durante el día? ¿O si el pronóstico del tiempo no está disponible? Tu plan tiene que ser lo bastante flexible para manejar estas sorpresas.

### Plan de decisiones básico

```pseudocode
IF el clima es lluvioso THEN
    llevar paraguas
ELSE
    dejar el paraguas en casa
END IF
```

Este plan funciona en situaciones normales, pero no tiene en cuenta los cambios repentinos ni la información que falta.

### Ajustar el plan a cambios repentinos del clima

```pseudocode
IF el clima es lluvioso THEN
    llevar paraguas
ELSE IF el clima está despejado en la mañana AND el pronóstico anuncia lluvia más tarde THEN
    llevar paraguas por si acaso
ELSE
    dejar el paraguas en casa
END IF
```

Aquí agregamos una rama **ELSE IF** para manejar el caso en que el clima está despejado ahora, pero se espera lluvia más tarde.

### Manejar la falta de datos del pronóstico

```pseudocode
IF el clima es lluvioso THEN
    llevar paraguas
ELSE IF el pronóstico no está disponible THEN
    llevar paraguas para ir a lo seguro
ELSE
    dejar el paraguas en casa
END IF
```

Este plan cubre la posibilidad de que el pronóstico no esté disponible, así que decides llevar el paraguas por si acaso.

## ¿Por qué usar ramas ELSE IF?

Usar **ELSE IF** permite que tu programa revise varias condiciones en orden, lo que hace tus instrucciones más completas y robustas. Te ayuda a cubrir con claridad los casos normales, los inesperados y los desconocidos.

## Tu turno: escribe pseudocódigo para bajadas repentinas de temperatura

Imagina que decides qué ponerte según la temperatura. Escribe pseudocódigo que maneje estas situaciones:

- Qué hacer si hace frío.
- Qué hacer si la temperatura baja de golpe.
- Una acción por defecto si falta el dato de temperatura.

Usa ramas **IF**, **ELSE IF** y **ELSE** para cubrir estos casos. Escribe tu pseudocódigo abajo:

```question eval="La persona debe escribir pseudocódigo que incluya las instrucciones IF, ELSE IF y ELSE. El pseudocódigo debe manejar: la temperatura es fría, la temperatura baja de forma inesperada y falta el dato de temperatura. Las respuestas deben usar una sintaxis de pseudocódigo adecuada, con la estructura IF/ELSE IF/ELSE."
CORRECT: IF la temperatura es fría THEN\n    ponerse chaqueta\nELSE IF la temperatura baja de forma inesperada THEN\n    ponerse chaqueta\nELSE IF falta el dato de temperatura THEN\n    ponerse chaqueta por seguridad\nELSE\n    usar ropa normal\nEND IF
CORRECT: IF la temperatura es menor que 15 THEN\n    ponerse chaqueta abrigada\nELSE IF la temperatura baja de repente THEN\n    ponerse chaqueta\nELSE IF el dato de temperatura no está disponible THEN\n    ponerse chaqueta por si acaso\nELSE\n    usar ropa de siempre\nEND IF
CORRECT: IF la temperatura es fría THEN\n    usar chaqueta\nELSE IF la temperatura baja de forma inesperada THEN\n    usar chaqueta\nELSE IF falta el dato de temperatura THEN\n    usar chaqueta por seguridad\nELSE\n    usar ropa normal\nEND IF
INCORRECT: ponerse chaqueta
INCORRECT: IF la temperatura es fría THEN ponerse chaqueta
INCORRECT: temperatura = fría
```











¡Sigue practicando estos patrones para construir planes de decisiones flexibles y listos para el mundo real!