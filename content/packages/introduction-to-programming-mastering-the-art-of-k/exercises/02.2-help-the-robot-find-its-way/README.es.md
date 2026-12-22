---
readingTime:
  minutes: 2.372
  words: 593
fkglResult: 7.42
---

# 02.2 Ayuda al robot a encontrar el camino

Ya aprendiste lo básico del pseudocódigo: ¡ahora es momento de poner a prueba tus habilidades! En esta lección ayudarás a un robot amigable a encontrar su camino escribiendo instrucciones en pseudocódigo.

## Recuerda lo básico

Antes de empezar, repasemos rápidamente lo que ya sabes:

- Usa **START** y **END** para marcar el inicio y el final de tus instrucciones
- Usa palabras de acción como **MOVE** para describir lo que debe hacer el robot
- Escribe un paso por línea
- Sé claro y específico

¿Listo? ¡Ayudemos al robot!

## Ejercicio 1: un camino simple

Mira el robot en la imagen de abajo. Tu tarea es escribir pseudocódigo que guíe al robot desde su posición inicial hasta la casilla marcada con una X. 

![/.learn/assets/xcvssdaa0b.jpg](/.learn/assets/xcvssdaa0b.jpg)





#### El robot necesita moverse hacia la derecha hasta llegar a la casilla marcada. Escribe tu pseudocódigo aquí abajo:

```question eval="El usuario debe escribir pseudocódigo que mueva al robot 4 veces a la derecha (o MOVE derecha 4 pasos) para llegar a la X. Debe incluir START y END."
CORRECT: START\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\nEND
CORRECT: START\n  MOVE derecha 4 pasos\nEND
CORRECT: START\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\nEND
INCORRECT: START\n  MOVE\nEND
INCORRECT: MOVE derecha 4 veces
INCORRECT: START\n  GO a la X\nEND
```

¡Muy bien! Guiaste al robot con éxito. Ahora probemos un camino un poco más desafiante.

## Ejercicio 2: un camino con un giro

Esta vez, el robot necesita seguir un camino que va primero a la derecha y luego hacia abajo. 
Mira la imagen y escribe pseudocódigo para guiar al robot hasta la casilla marcada con una X. 

![/.learn/assets/xcvssdaa1b.jpg](/.learn/assets/xcvssdaa1b.jpg)





#### Piénsalo con cuidado: el robot necesita moverse primero a la derecha y luego hacia abajo. Escribe tu pseudocódigo:

```question eval="El usuario debe escribir pseudocódigo que mueva al robot 4 veces a la derecha y luego 2 veces hacia abajo (o algo equivalente) para llegar a la X. Debe incluir START y END."
CORRECT: START\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\n  MOVE derecha\n  MOVE abajo\n  MOVE abajo\nEND
CORRECT: START\n  MOVE derecha 4 pasos\n  MOVE abajo 2 pasos\nEND
CORRECT: START\n  MOVE derecha 4 veces\n  MOVE abajo 2 veces\nEND
INCORRECT: START\n  MOVE derecha\n  MOVE abajo\nEND
INCORRECT: START\n  GO a la X\nEND
INCORRECT: MOVE derecha y luego abajo
```

¡Excelente! Completaste con éxito los dos ejercicios. ¡Ya le estás agarrando la mano a escribir pseudocódigo claro, paso a paso! 

---





## Lo que aprendiste

Al completar estos ejercicios, practicaste:
- Usar START y END correctamente
- Escribir instrucciones de movimiento claras
- Dividir un camino en pasos individuales
- Seguir una secuencia de acciones en orden

Sigue practicando: ¡estas habilidades son la base de toda la programación!















 

 



 

































