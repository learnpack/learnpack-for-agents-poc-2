---
readingTime:
  minutes: 1.852
  words: 463
fkglResult: 5.85
---

# 06.0 Repetir tareas con bucles

Los bucles son tu nueva herramienta para que los programas trabajen de forma más inteligente, no más dura. Te permiten repetir acciones de forma eficiente y controlar cuándo empiezan y cuándo terminan esas repeticiones. 

Con los bucles, puedes diseñar instrucciones que manejen tareas de cualquier tamaño sin quedarte atascado ni escribir los mismos pasos una y otra vez.

## ¿Qué son los bucles? 





 



Un **bucle** es una forma de decirle a una máquina que haga algo repetidamente hasta que se cumpla cierta condición. En lugar de escribir la misma instrucción muchas veces, la escribes una sola vez y le dices a la máquina cuántas veces repetirla o bajo qué condiciones. 





Imagina que tienes una pila de platos para lavar. En lugar de decir "lava el plato 1", "lava el plato 2" y así sucesivamente, puedes decir:

```pseudocode
WHILE haya platos para lavar DO
    lavar un plato
END WHILE
```

Esto significa: sigue lavando los platos uno por uno hasta que no quede ninguno.

## Tipos de bucles

Hay dos tipos comunes de bucles que vas a usar:

- **Bucle For**: repite una cantidad específica de veces.

  Ejemplo: aplaude 5 veces.

  ```pseudocode
  FOR count FROM 1 TO 5 DO
      aplaudir
  END FOR
  ```

- **Bucle While**: repite mientras una condición sea verdadera.

  Ejemplo: sigue corriendo mientras no estés cansado.

  ```pseudocode
  WHILE no estés cansado DO
      seguir corriendo
  END WHILE
  ```

## Evitar los bucles sin fin

Los bucles son poderosos, pero pueden causar problemas si nunca se detienen. Esto se llama **bucle infinito** o "agujero negro".

Por ejemplo:

```pseudocode
WHILE hungry DO
    comer
END WHILE
```

Si nunca te llenas, ¡este bucle nunca termina!

### Cómo solucionarlo

Asegúrate de que algo dentro del bucle cambie la condición:

```pseudocode
WHILE hungry DO
    comer
    IF full THEN
        hungry = false
    END IF
END WHILE
```

Aquí, comer termina por llenarte, así que el bucle se detiene.

## ¿Por qué usar bucles?

Los bucles ahorran tiempo y esfuerzo. Te ayudan a:

- Automatizar tareas repetitivas.
- Escribir instrucciones más limpias y cortas.
- Manejar tareas de cualquier tamaño, incluso si no sabes de antemano cuántas veces hay que repetir.

## Resumen

- Los **bucles** repiten acciones según una cantidad o una condición.
- Los **bucles For** repiten una cantidad fija de veces.
- Los **bucles While** repiten mientras una condición siga siendo verdadera.
- Incluye siempre una forma de detener tus bucles para evitar la repetición infinita.
---

