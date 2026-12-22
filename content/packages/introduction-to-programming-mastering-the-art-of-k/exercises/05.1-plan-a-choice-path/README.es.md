---
readingTime:
  minutes: 2.308
  words: 577
fkglResult: 9.7
---

# 05.1 Planear un camino de decisiones

Imagina que estás decidiendo qué ponerte según el clima y la temperatura. Esta decisión involucra varias condiciones y opciones, que es exactamente lo que los **condicionales** nos ayudan a expresar en programación.

## Entender las ramas múltiples en los condicionales

En pseudocódigo, los condicionales nos permiten revisar distintas condiciones, una tras otra, usando las instrucciones **IF**, **ELSE IF** y **ELSE**. Así funciona:

- **IF** revisa la primera condición.
- **ELSE IF** revisa otra condición si el IF anterior fue falso.
- **ELSE** cubre todos los demás casos que no atraparon las condiciones anteriores.

Esta estructura asegura que cada situación posible se maneje con claridad.

## Ejemplo: elegir la ropa según el clima

```pseudocode
IF el clima es "lluvioso" THEN
    ponerse "impermeable"
    llevar "paraguas"
ELSE IF el clima es "frío" THEN
    ponerse "chaqueta"
ELSE IF el clima es "caluroso" THEN
    ponerse "camiseta"
ELSE
    ponerse "ropa normal"
END IF

IF la temperatura es menor que 10 THEN
    ponerse "guantes"
ELSE IF la temperatura es mayor que 30 THEN
    ponerse "lentes de sol"
END IF
```

En este ejemplo:

- El primer condicional revisa el clima y decide qué ponerse.
- El segundo condicional agrega accesorios según la temperatura.

Fíjate en que cada condición es específica, y el **ELSE** asegura que, si ninguna de las condiciones se cumple, se realice una acción por defecto.

## ¿Por qué usar varias ramas?

Usar varias ramas ayuda a tu programa a manejar muchos escenarios distintos sin confusión. Hace que tus instrucciones sean precisas y completas.

## Consejo para practicar

Intenta agregar una condición para el clima "nevado". Decide qué ponerte en ese caso y agrégalo como otra rama **ELSE IF**. Esto te ayudará a practicar cómo manejar varias posibilidades.

## Conexión con el mundo real

Apps como Instagram o Twitter usan una lógica condicional parecida para decidir qué contenido mostrarte según tus preferencias o la hora del día. Aprender a escribir condicionales claros es un paso clave para pensar como programador.

--- 

![/.learn/assets/2wshknlw7fp2.png](/.learn/assets/2wshknlw7fp2.png)





---

## Tu turno: explícalo con tus palabras

Describe cómo IF, ELSE IF y ELSE ayudan a un programa a decidir cuando hay varias condiciones posibles.

```question eval="La persona debe explicar que IF revisa la primera condición, ELSE IF revisa condiciones adicionales si las anteriores son falsas y ELSE cubre todos los demás casos, lo que permite al programa elegir la acción correcta entre varias posibilidades."
CORRECT: IF revisa la primera condición, ELSE IF revisa otras condiciones si la primera es falsa y ELSE maneja todos los casos restantes.
CORRECT: Permiten que el programa pruebe varias condiciones en orden y elija la acción correcta.
INCORRECT: IF y ELSE IF hacen lo mismo, ELSE no hace falta.
INCORRECT: ELSE IF se usa para repetir la misma condición varias veces.
CORRECT: Usar IF, ELSE IF y ELSE ayuda a cubrir todos los escenarios posibles con claridad.
```

Este ejercicio te ayudará a afianzar lo que entiendes sobre cómo planear caminos de decisiones con condicionales. ¡Sigue practicando para ganar confianza al escribir instrucciones claras y lógicas!