# Gestión de Recursos con Gestores de Contexto 🔄

¡Hola! Vamos a aprender sobre la gestión adecuada de recursos usando gestores de contexto.

## ¿Por qué Usar Gestores de Contexto? 🤔

Piensa en los recursos como pedir prestados libros de una biblioteca:
- Necesitas registrarlos adecuadamente
- Usarlos con cuidado
- Siempre devolverlos cuando termines
- Manejar cualquier problema que ocurra

## ¿Qué Hace una Buena Gestión de Recursos? 📝

1. Siempre limpia los recursos
2. Maneja los errores adecuadamente
3. Usa gestores de contexto (declaraciones with)
4. Sigue el principio RAII (Resource Acquisition Is Initialization)

## Ejemplos Malos vs Buenos 📊

Malo (Gestión manual de recursos):
```python
file = open("data.txt")
# ¿Qué pasa si ocurre un error aquí?
file.write("data")
file.close()  # ¡Podría nunca llegar aquí!
```

Bueno (Usando gestor de contexto):
```python
with open("data.txt") as file:
    file.write("data")
# El archivo se cierra automáticamente, incluso si ocurre un error
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás código que maneja conexiones de base de datos y archivos
2. El código tiene varios problemas de gestión de recursos:
   - Los recursos podrían no cerrarse adecuadamente
   - El manejo de errores está incompleto
   - El código de limpieza podría omitirse
   - No usa gestores de contexto

3. Tu trabajo es:
   - Implementar gestores de contexto
   - Asegurar la limpieza adecuada de recursos
   - Manejar errores correctamente
   - Usar declaraciones 'with'

## Resultado Esperado 🎯

Cuando termines:
- Todos los recursos deben estar gestionados adecuadamente
- La limpieza debe ocurrir automáticamente
- Los errores deben manejarse con elegancia
- El código debe ser más confiable

## Pistas 💡

- Usa gestores de contexto siempre que sea posible
- Implementa `__enter__` y `__exit__`
- Limpia los recursos en el orden correcto
- Prueba escenarios de error
- Considera gestores de contexto anidados

## Valida tu conocimiento 🤓

1. ¿Por qué deberías usar gestores de contexto?

    - [x] Aseguran que los recursos se limpien adecuadamente, incluso si ocurren errores
    - [ ] Hacen que el código se ejecute más rápido
    - [ ] Usan menos memoria
    - [ ] Python los requiere para todos los recursos

2. ¿Cuál afirmación es verdadera sobre la declaración 'with'?

    - [ ] Solo funciona con archivos
    - [ ] Hace que el código sea más lento
    - [x] Maneja automáticamente la configuración y limpieza de recursos
    - [ ] Previene todos los errores posibles

¡Listo para gestionar recursos adecuadamente? ¡Limpiemos ese código! 🚀
