# Siendo Consistente con los Nombres 🎯

¡Hola! Ahora vamos a hablar sobre ser consistente con nuestros nombres de variables.

## ¿Por qué ser consistente? 🤔

Imagina leer un libro donde el personaje principal se llama "Juan" en un capítulo, "Juanito" en otro, y "J" en otro. Confuso, ¿verdad? ¡Lo mismo ocurre con los nombres de variables!

## Reglas para la Consistencia 📏

1. Si nombras algo `edad_usuario`, no uses `edadUsuario` o `edad_del_usuario` en otro lugar
2. Mantente con un estilo (snake_case en Python)
3. Usa el mismo patrón para cosas similares

## Ejemplos 📝

Nombres inconsistentes (Malo):
```python
nombreUsuario = "Alice"
edad_usuario = 25
CorreoUsuario = "alice@email.com"
```

Nombres consistentes (Bueno):
```python
nombre_usuario = "Alice"
edad_usuario = 25
correo_usuario = "alice@email.com"
```

## Tu Tarea 📝

1. Abre `app.py` - encontrarás un programa de carrito de compras
2. ¡Los nombres están por todas partes! Busca:
   - Casos mixtos (`listaItems` vs `precio_total`)
   - Nombres de funciones inconsistentes (`AgregarItem` vs `obtener_TotalCarrito`)
   - Patrones de nombres de variables inconsistentes

3. Tu trabajo es:
   - Arreglar todos los nombres de variables para usar snake_case
   - Hacer que los nombres de funciones sean consistentes
   - Usar el mismo patrón para elementos similares
   - ¡No cambiar cómo funciona el programa!

## Resultado Esperado 🎯

Cuando termines:
- Todos los nombres deben seguir el estilo snake_case de Python
- Los elementos similares deben usar patrones de nombres similares
- El carrito de compras debe seguir funcionando de la misma manera

## Pistas 💡

- Busca palabras capitalizadas en nombres de variables
- Revisa los nombres de funciones para consistencia
- Asegúrate de que elementos relacionados usen patrones similares
- Prueba el carrito para asegurarte de que aún funciona

## Valida tu conocimiento 🤓

1. ¿Qué tiene de malo mezclar convenciones de nombres en la misma base de código?

    - [x] Hace que el código sea más difícil de leer y mantener
    - [ ] Hace que el programa se ejecute más lento
    - [ ] Python generará un error
    - [ ] Nada, es solo una cuestión de preferencia

2. En Python, ¿qué convención de nombres deberías usar para nombres de funciones?

    - [ ] camelCase
    - [x] snake_case
    - [ ] PascalCase
    - [ ] SCREAMING_SNAKE_CASE

¿Listo para hacer el código más consistente? ¡Adelante! 💪
