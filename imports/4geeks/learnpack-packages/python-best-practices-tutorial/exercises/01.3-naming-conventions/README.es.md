# Convenciones de Nombres en Python 🐍

¡Hola! Vamos a aprender sobre las reglas especiales de nombres en Python que todos los desarrolladores de Python siguen.

## Estilos de Nombres en Python 📝

1. snake_case para variables y funciones:
   ```python
   nombre_usuario = "Alice"
   def calcular_total():
   ```

2. MAYÚSCULAS para constantes:
   ```python
   PUNTUACION_MAXIMA = 1000
   NIVEL_PREDETERMINADO = 1
   ```

3. PascalCase para clases:
   ```python
   class JugadorJuego:
   class TableroPuntuaciones:
   ```

## Tu Tarea 📝

1. Abre `app.py` - encontrarás un programa de seguimiento de progreso del juego
2. ¡El código ignora las convenciones de nombres de Python! Busca:
   - Variables usando camelCase en lugar de snake_case
   - Constantes que no están en MAYÚSCULAS
   - Nombres de clases que no usan PascalCase
   - Nombres de funciones con estilos mixtos

3. Tu trabajo es:
   - Arreglar todos los nombres de variables para usar snake_case
   - Hacer las constantes en MAYÚSCULAS
   - Usar PascalCase para el nombre de la clase
   - Hacer que los nombres de funciones sean consistentes con snake_case
   - ¡No cambiar cómo funciona el programa!

## Resultado Esperado 🎯

Cuando termines:
- Todas las variables deben usar snake_case
- Las constantes deben estar en MAYÚSCULAS
- El nombre de la clase debe usar PascalCase
- Todas las funciones deben usar snake_case
- El juego debe seguir funcionando de la misma manera

## Problemas Comunes a Arreglar 🔍

En el código, busca:
- `maxPuntuacion` → `PUNTUACION_MAXIMA`
- `jugadorJuego` → `JugadorJuego`
- `ActualizarPuntuacion` → `actualizar_puntuacion`
- `puntuacionActual` → `puntuacion_actual`

## Pistas 💡

- Las constantes son valores que no cambian
- Los nombres de clases deben comenzar con mayúscula
- Todo lo demás debe usar snake_case
- Prueba el juego para asegurarte de que aún funciona

## Valida tu conocimiento 🤓

1. ¿Cuál de estos sigue las convenciones de nombres correctas de Python?

    - [ ] class cuentaUsuario:
    - [ ] USUARIOS_MAXIMOS = 100
    - [ ] def calcularTotal():
    - [x] def calcular_total():

2. ¿Por qué usamos MAYÚSCULAS para las constantes en Python?

    - [x] Para dejar claro que estos valores no deben cambiar
    - [ ] Porque hace que el código se ejecute más rápido
    - [ ] Es requerido por el intérprete de Python
    - [ ] Para hacer que el código se vea más importante

¿Listo para seguir las reglas de nombres de Python? ¡Hagámoslo ver profesional! 🚀
