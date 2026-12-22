# Manejo Básico de Excepciones 🛡️

¡Hola! Vamos a aprender sobre el manejo adecuado de excepciones en Python.

## ¿Por qué el Manejo Adecuado de Excepciones? 🤔

Piensa en cruzar una calle:
- Mira a ambos lados (verifica posibles problemas)
- Usa los cruces peatonales (maneja los problemas de forma segura)
- No corras sin mirar (evita el uso de try-except sin especificar)

## ¿Qué Hace un Buen Manejo de Excepciones? 📝

1. Captura excepciones específicas (no solo `except:`)
2. Maneja los errores con elegancia
3. Proporciona mensajes de error significativos
4. Limpia los recursos adecuadamente

## Ejemplos Malos vs Buenos 📊

Malo (Capturando todas las excepciones):
```python
try:
    do_something()
except:  # ¡Nunca hagas esto!
    pass
```

Bueno (Manejo específico de excepciones):
```python
try:
    value = int(user_input)
except ValueError as e:
    print(f"Por favor ingresa un número válido: {e}")
except TypeError as e:
    print(f"Tipo de entrada inválido: {e}")
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás código con mal manejo de excepciones
2. El código tiene varios problemas:
   - Usa cláusulas `except` sin especificar
   - Ignora errores silenciosamente
   - No proporciona mensajes de error útiles
   - Mezcla múltiples operaciones en un solo bloque try

3. Tu trabajo es:
   - Capturar excepciones específicas
   - Agregar mensajes de error significativos
   - Dividir operaciones en bloques try separados
   - Manejar cada caso de error apropiadamente

## Resultado Esperado 🎯

Cuando termines:
- Cada error debe ser capturado específicamente
- Los usuarios deben ver mensajes de error útiles
- Los recursos deben ser manejados adecuadamente
- El código debe ser más confiable

## Pistas 💡

- Piensa en qué puede salir mal
- Usa tipos de excepción apropiados
- Agrega contexto a los mensajes de error
- Mantén los bloques try enfocados
- Prueba escenarios de error

## Valida tu conocimiento 🤓

1. ¿Por qué deberías evitar usar cláusulas except sin especificar?

    - [x] Pueden ocultar errores graves y dificultar la depuración
    - [ ] Hacen que el código se ejecute más lento
    - [ ] Usan más memoria
    - [ ] Python lo recomienda contra ellos en PEP 8

2. ¿Cuál es la mejor práctica para manejar múltiples excepciones posibles?

    - [ ] Capturar todas las excepciones con una sola cláusula except
    - [x] Usar múltiples cláusulas except para diferentes tipos de excepción
    - [ ] Ignorar las excepciones por completo
    - [ ] Agregar una cláusula finally

¡Listo para manejar esas excepciones correctamente? ¡Vamos! 💪
