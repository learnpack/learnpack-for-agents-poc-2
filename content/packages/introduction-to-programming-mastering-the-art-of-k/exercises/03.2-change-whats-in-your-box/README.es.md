---
readingTime:
  minutes: 1.616
  words: 404
fkglResult: 5.67
---

# 03.2 Cambiar lo que hay en la caja

Imagina que tienes una caja especial con la etiqueta **toy** (juguete) donde guardas tu objeto favorito. Un día, decides cambiar el osito de peluche que hay dentro por un autito de juguete. En programación, esto es como **cambiar el valor guardado en una variable**.

## Actualizar el valor de una variable

Una **variable** es como una caja con etiqueta que guarda información. Puedes poner algo dentro y, más adelante, reemplazarlo por algo nuevo.

Así se ve en pseudocódigo:

```pseudocode
// Al principio, la caja con la etiqueta 'toy' guarda un osito de peluche
toy = "teddy bear"

// Más tarde, cambias el contenido por un auto
toy = "car"
```

Cuando le asignas un nuevo valor a una variable, el valor anterior se descarta y se reemplaza por el nuevo. Esto permite que tu programa responda a los cambios, como actualizar un puntaje o cambiar el estado de un usuario.

## Ejemplo de la vida real: el estado del usuario

Piensa en una aplicación social donde un usuario puede estar **offline** (desconectado) u **online** (conectado). La aplicación lleva el control de esto con una variable llamada `userStatus`.

```pseudocode
userStatus = "offline"  // El usuario empieza desconectado

// Cuando el usuario inicia sesión:
userStatus = "online"
```

El programa actualiza la variable `userStatus` para reflejar el estado actual.

## Patrón de práctica para actualizar variables

1. Identifica la variable que quieres cambiar.
2. Usa el operador de asignación `=` para darle un nuevo valor.
3. El valor anterior se reemplaza por el nuevo.

## Pruébalo tú mismo

Imagina que tienes una variable `favoriteSnack` que empieza con el valor `"chips"`. Ahora quieres cambiarla a `"fruit"`.

```pseudocode
favoriteSnack = "chips"
favoriteSnack = "fruit"
```

Este cambio sencillo muestra cómo las variables se pueden actualizar en cualquier momento.

## ¿Por qué es importante?

Las variables son contenedores flexibles. Poder cambiar lo que hay dentro de ellas permite que tus programas sean dinámicos e interactivos.






