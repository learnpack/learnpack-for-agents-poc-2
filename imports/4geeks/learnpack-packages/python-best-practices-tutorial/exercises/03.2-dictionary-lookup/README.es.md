# Usando Diccionarios en Lugar de If-Else 📚

¡Hola! Vamos a aprender sobre el uso de diccionarios para reemplazar largas cadenas de declaraciones if-else.

## ¿Por Qué Usar Diccionarios? 🤔

Piensa en una máquina expendedora:
- Mala manera: Verificar cada botón uno por uno con if-else
- Buena manera: Tener una tabla de búsqueda que relacione botones con artículos

## Ejemplo Malo vs Bueno 📊

Malo (Cadena de If-Else):
```python
def obtener_mensaje_dia(dia):
    if dia == "lunes":
        return "Inicio de semana laboral"
    elif dia == "martes":
        return "¡Martes de Tacos!"
    elif dia == "miercoles":
        return "Mitad de semana"
    elif dia == "jueves":
        return "Casi Viernes"
    elif dia == "viernes":
        return "¡Por fin Viernes!"
    else:
        return "¡Fin de semana!"
```

Bueno (Búsqueda en Diccionario):
```python
MENSAJES_DIA = {
    "lunes": "Inicio de semana laboral",
    "martes": "¡Martes de Tacos!",
    "miercoles": "Mitad de semana",
    "jueves": "Casi Viernes",
    "viernes": "¡Por fin Viernes!",
}

def obtener_mensaje_dia(dia):
    return MENSAJES_DIA.get(dia, "¡Fin de semana!")
```

¡Mucho más limpio, ¿verdad? 😊

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás una función que maneja permisos de usuario
2. El código usa una larga cadena de if-else para establecer permisos para diferentes tipos de usuarios
3. Tu trabajo es:
   - Reemplazar la cadena if-else con un diccionario
   - Crear una tabla de búsqueda de permisos
   - Usar el método `.get()` del diccionario para permisos predeterminados
   - Mantener toda la misma lógica de permisos

## Resultado Esperado 🎯

Cuando termines:
- El código debe usar un diccionario para permisos
- Todos los tipos de usuario deben tener los mismos permisos que antes
- El código debe ser más corto y limpio
- Los usuarios desconocidos aún deben obtener permisos predeterminados

## Pistas 💡

- Crea un diccionario a nivel superior para todos los conjuntos de permisos
- Usa otro diccionario para permisos predeterminados
- Piensa en organizar los permisos por tipo de usuario
- Prueba todos los tipos de usuario para asegurarte de que funcionen
- Asegúrate de que los usuarios desconocidos aún obtengan acceso restringido

## Valida tu conocimiento 🤓

1. ¿Por qué es mejor usar una búsqueda en diccionario que una larga cadena if-else?

    - [x] Es más eficiente y más fácil de mantener
    - [ ] Los diccionarios usan menos memoria
    - [ ] Las declaraciones if-else están obsoletas
    - [ ] Python requiere usar diccionarios

2. ¿Cuándo deberías usar un diccionario en lugar de declaraciones if-else?

    - [ ] Siempre, if-else nunca debe usarse
    - [x] Cuando tienes muchas condiciones que verifican coincidencias exactas
    - [ ] Solo cuando trabajas con cadenas
    - [ ] Cuando necesitas comparar números

¿Listo para reemplazar esas declaraciones if-else? ¡Vamos a hacerlo! 💪
