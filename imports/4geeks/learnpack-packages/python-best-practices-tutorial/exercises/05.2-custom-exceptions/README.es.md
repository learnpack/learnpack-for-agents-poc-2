# Creando Excepciones Personalizadas 🎨

¡Hola! Vamos a aprender sobre la creación de nuestras propias clases de excepción para un mejor manejo de errores.

## ¿Por qué Excepciones Personalizadas? 🤔

Piensa en las excepciones como mensajes de error:
- Las excepciones incorporadas son como mensajes de error genéricos
- Las excepciones personalizadas son como mensajes detallados específicos
- Ayudan a manejar mejor casos de error específicos

## ¿Qué Hace una Buena Excepción Personalizada? 📝

1. Nombres claros y descriptivos
2. Específica para las necesidades de tu aplicación
3. Jerarquía correctamente organizada
4. Mensajes de error significativos

## Ejemplos Malos vs Buenos 📊

Malo (Usando excepciones genéricas):
```python
if not is_valid:
    raise Exception("Algo salió mal")  # ¡Demasiado genérico!
```

Bueno (Usando excepciones personalizadas):
```python
class UserValidationError(ValueError):
    """Se lanza cuando los datos del usuario son inválidos"""
    pass

if not is_valid:
    raise UserValidationError("El nombre de usuario debe tener al menos 3 caracteres")
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás código que valida puntajes de juego
2. El código usa excepciones genéricas para un caso específico:
   - Validación de puntaje negativo

3. Tu trabajo es:
   - Crear una clase de excepción personalizada
   - Usar un nombre significativo para la excepción
   - Agregar documentación apropiada
   - Mejorar los mensajes de error

## Resultado Esperado 🎯

Cuando termines:
- Cada error debe tener su propia clase de excepción
- Los mensajes de error deben ser específicos y útiles
- La jerarquía de excepciones debe tener sentido
- El código debe ser más fácil de mantener

## Pistas 💡

- Usa nombres descriptivos
- Hereda de las clases base apropiadas
- Agrega docstrings a las clases de excepción
- Prueba diferentes escenarios de error

## Valida tu conocimiento 🤓

1. ¿Cuándo deberías crear una clase de excepción personalizada?

    - [ ] Nunca, las excepciones incorporadas son suficientes
    - [x] Cuando necesitas manejar errores específicos de la aplicación
    - [ ] Solo para depuración
    - [ ] Cuando quieres código más rápido

2. ¿Cuál es la mejor clase base para la mayoría de las excepciones personalizadas?

    - [ ] BaseException
    - [x] Exception o sus subclases (ValueError, TypeError, etc.)
    - [ ] object
    - [ ] Cualquier clase funcionará

¿Listo para crear algunas excepciones personalizadas? ¡Hagámoslo! 💪
