---
readingTime:
  minutes: 1.764
  words: 441
fkglResult: 5.33
---

# 06.2 Detener un bucle a tiempo

Los bucles son geniales para repetir acciones, pero a veces necesitas una forma de detener el bucle cuando cambia cierta condición. Aquí es donde una **variable centinela** resulta muy útil.

## ¿Qué es una variable centinela?

Una **variable centinela** funciona como un guardia o una bandera que controla si un bucle debe seguir ejecutándose o detenerse. Por lo general guarda un valor booleano (`true` o `false`) que el bucle revisa cada vez que se ejecuta.

Piensa en ella como un semáforo para tu bucle:

- Cuando el centinela es `false`, el bucle sigue.
- Cuando el centinela cambia a `true`, el bucle se detiene.

## Ejemplo: aplaudir hasta cansarte

Veamos cómo funciona esto con un ejemplo en el que aplaudes una y otra vez hasta que te sientes cansado.

```pseudocode
// Paso 1: Inicializa la variable centinela
isTired = false  // Todavía no estás cansado

// Paso 2: Inicia el bucle controlado por el centinela
WHILE isTired is false DO
    aplaudir
    // Paso 3: Revisa si te sientes cansado
    IF te sientes cansado THEN
        isTired = true  // Cambia el centinela para detener el bucle
    END IF
END WHILE
```

- El bucle empieza porque `isTired` es `false`.
- Después de cada aplauso, revisa si estás cansado.
- Cuando te cansas, `isTired` pasa a ser `true` y el bucle se detiene.

## ¿Por qué usar un centinela?

Usar un centinela ayuda a evitar los **bucles infinitos**: bucles que nunca se detienen porque su condición nunca cambia. Te da control sobre cuándo debe terminar el bucle según condiciones reales.

## Quiz rápido: ¡Pon a prueba lo que aprendiste!

Elige la respuesta correcta para cada pregunta.

1. ¿Qué hace una variable centinela en un bucle?

   - [ ] Cuenta cuántas veces se ejecuta el bucle.
   - [x] Controla cuándo debe detenerse el bucle.
   - [ ] Guarda el resultado del bucle.

2. En el ejemplo de los aplausos, ¿qué valor tiene la variable centinela `isTired` mientras el bucle se ejecuta?

   - [x] false
   - [ ] true
   - [ ] null

3. ¿Qué pasa si la variable centinela nunca cambia dentro del bucle?

   - [ ] El bucle se detiene de inmediato.
   - [ ] El bucle se ejecuta una sola vez.
   - [x] El bucle se ejecuta para siempre (bucle infinito).

4. ¿Cuál es un buen nombre para una variable centinela que controla un bucle mientras el usuario tiene la sesión iniciada?

   - [ ] userName
   - [x] isLoggedIn
   - [ ] userAge


Sigue practicando: piensa en otras situaciones en las que te gustaría que un bucle se detenga cuando cambia una condición. ¡Entender los centinelas te ayudará a escribir bucles más seguros e inteligentes!