# Retornos Tempranos en Funciones 🔄

¡Hola! Vamos a aprender sobre el uso de retornos tempranos para hacer nuestro código más limpio y fácil de entender.

## ¿Por Qué Usar Retornos Tempranos? 🤔

Piensa en un guardia de seguridad verificando entradas a un evento:
- Si no tienes entrada, te detiene inmediatamente
- Si la entrada no es válida, te detiene inmediatamente
- Si eres menor de edad, te detiene inmediatamente
- Solo si pasas todas las verificaciones, te deja entrar

¡Los retornos tempranos funcionan de la misma manera!

## Ejemplos Buenos vs Malos 📊

Malo (Anidación profunda):
```python
def verificar_acceso(usuario):
    if usuario:
        if usuario.edad >= 18:
            if usuario.tiene_entrada:
                if usuario.entrada.es_valida:
                    return "¡Bienvenido al evento!"
                else:
                    return "Entrada no válida"
            else:
                return "No tienes entrada"
        else:
            return "Debes ser mayor de edad"
    else:
        return "Usuario no encontrado"
```

Bueno (Retornos tempranos):
```python
def verificar_acceso(usuario):
    if not usuario:
        return "Usuario no encontrado"
    
    if usuario.edad < 18:
        return "Debes ser mayor de edad"
    
    if not usuario.tiene_entrada:
        return "No tienes entrada"
    
    if not usuario.entrada.es_valida:
        return "Entrada no válida"
    
    return "¡Bienvenido al evento!"
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás código que verifica el acceso de usuarios
2. El código usa demasiados if-else anidados
3. Tu trabajo es:
   - Usar retornos tempranos
   - Eliminar la anidación profunda
   - Hacer el código más fácil de leer
   - Mantener la misma lógica

## Resultado Esperado 🎯

Cuando termines:
- El código debe ser más plano (menos anidado)
- Cada condición debe tener un retorno temprano claro
- La lógica debe ser más fácil de seguir
- Todas las verificaciones deben seguir funcionando

## Pistas 💡

- Verifica las condiciones negativas primero
- Retorna temprano cuando encuentres un problema
- Evita la anidación profunda
- Mantén el código plano y simple

## Valida tu conocimiento 🤓

1. ¿Por qué son útiles los retornos tempranos?

    - [x] Reducen la complejidad y hacen el código más fácil de leer
    - [ ] Hacen que el código se ejecute más rápido
    - [ ] Usan menos memoria
    - [ ] Son requeridos por Python

2. ¿Cuál es la mejor práctica al usar retornos tempranos?

    - [ ] Usarlos solo al final de la función
    - [x] Verificar casos negativos primero y retornar temprano
    - [ ] Evitar usarlos por completo
    - [ ] Usarlos solo en bucles

¿Listo para simplificar tu código con retornos tempranos? ¡Vamos a ello! 💪
