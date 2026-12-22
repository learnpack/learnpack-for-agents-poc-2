---
readingTime:
  minutes: 2.024
  words: 506
fkglResult: 5.81
---

# 02.1 Un plan en pseudocódigo

Ahora que sabes qué es el pseudocódigo, aprendamos a escribirlo bien. Así como las oraciones necesitan mayúsculas y puntos, el pseudocódigo tiene sus propias reglas sencillas para que sea claro y ordenado.

## Estructura básica del pseudocódigo

Cuando escribes pseudocódigo, usas palabras especiales para marcar dónde empiezan y dónde terminan tus instrucciones. Piensa en ello como poner un título al principio de una receta y escribir "Fin" al final de un cuento.

**Nota importante:** el pseudocódigo no tiene una única sintaxis estándar. Distintas personas y cursos usan estilos diferentes. En este curso usaremos un estilo simple y claro que te ayude a aprender. A medida que avances, verás que el pseudocódigo puede ser flexible: lo más importante es que tus instrucciones sean claras y fáciles de entender.

### START y END

Todo pseudocódigo empieza con **START** (inicio) y termina con **END** (fin). Estas palabras funcionan como sujetalibros: muestran dónde empiezan y dónde terminan tus instrucciones.

Aquí tienes un ejemplo sencillo:

```pseudocode
START
  Toma dos rebanadas de pan
  Unta mantequilla de maní en una rebanada
  Junta las rebanadas
END
```

¿Ves cómo START y END envuelven todos los pasos? Así queda claro que estas instrucciones van juntas como un plan completo.

## Comandos básicos

En pseudocódigo usas palabras de acción simples para describir lo que debe pasar. Estas son algunas comunes:

- **MOVE** (mover): moverse de un lugar a otro
- **TURN** (girar): cambiar de dirección
- **GET** (tomar): recoger u obtener algo
- **PUT** (poner): colocar algo en algún lugar
- **DO** (hacer): realizar una acción

### Ejemplo: una rutina matutina sencilla

```plaintext
START
  DO levantarse de la cama
  MOVE al baño
  DO cepillarse los dientes
  MOVE a la cocina
  GET un vaso de agua
  DRINK el agua
END
```

¿Notas cómo cada paso usa una palabra de acción clara? Eso hace que el pseudocódigo sea fácil de leer y entender.

## Ejemplo: guiar a un robot

Imagina que tienes un robot amigable que necesita moverse por una cuadrícula. Puedes guiarlo usando comandos simples de pseudocódigo. 

![/.learn/assets/fjafjeioaf.jpg](/.learn/assets/fjafjeioaf.jpg)



Supongamos que el robot necesita moverse 3 pasos a la derecha:

```plaintext
START
  MOVE derecha
  MOVE derecha
  MOVE derecha
END
```

O podemos hacerlo aún más claro indicando cuántos pasos:

```plaintext
START
  MOVE derecha 3 pasos
END
```

¡Las dos formas son correctas! Lo importante es que tus instrucciones sean claras y completas.

## Consejos para escribir un buen pseudocódigo

1. **Usa siempre START y END** para marcar el inicio y el final de tus instrucciones
2. **Usa palabras de acción** como MOVE, GET, PUT para describir lo que pasa
3. **Escribe un paso por línea** para mantener todo ordenado
4. **Sé específico**: escribe "MOVE derecha 3 pasos" en lugar de solo "moverse a algún lado" 
---





## Tu turno: escribe tu primer pseudocódigo

Escribe pseudocódigo para una de estas tareas sencillas usando START, END y palabras de acción:

- Preparar una taza de té
- Alistarte para salir de casa
- Darle de comer a una mascota

¡Recuerda usar START y END, y palabras de acción claras en cada paso!

```question eval="El usuario debe escribir pseudocódigo que incluya START y END, y que use palabras de acción como GET, MOVE, PUT, DO. Los pasos deben ser claros y estar ordenados."
CORRECT: START\n  GET una taza\n  PUT una bolsita de té en la taza\n  ADD agua caliente\nEND
CORRECT: START\n  GET las llaves\n  GET la billetera\n  MOVE a la puerta\n  OPEN la puerta\nEND
CORRECT: START\n  GET comida para mascotas\n  PUT la comida en el plato\n  GIVE el plato a la mascota\nEND
INCORRECT: Preparar té: tomar taza, agregar agua
INCORRECT: START\n  preparar té\nEND
```

¡Excelente trabajo! Estás aprendiendo lo básico del pseudocódigo. ¡En la próxima lección practicarás estas habilidades guiando a un robot por un laberinto!

































