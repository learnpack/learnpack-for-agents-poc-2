# Gestionando Parámetros de Funciones 📦

¡Hola! Vamos a aprender sobre cómo mantener los parámetros de nuestras funciones limpios y organizados.

## ¿Por Qué Preocuparse por los Parámetros? 🤔

Piensa en pedir comida:
- Muy pocos detalles: "Quiero una pizza" (¿Qué tamaño? ¿Qué ingredientes?)
- Demasiados detalles: "Quiero una pizza grande, masa delgada, mitad pepperoni, cuarto champiñones, cuarto aceitunas, extra queso en el lado del pepperoni, poco queso en el lado de las aceitunas, bien cocida pero no quemada..."

¡Al igual que al pedir comida, las funciones funcionan mejor cuando tienen la cantidad correcta de información!

## ¿Qué Hace Buenos a los Parámetros? 📝

1. Mantén pequeño el número de parámetros (idealmente 3 o menos)
2. Usa nombres descriptivos para los parámetros
3. Agrupa parámetros relacionados en objetos
4. Usa valores predeterminados cuando tenga sentido

## Ejemplos Buenos vs Malos 📊

Malo (Demasiados parámetros):
```python
def crear_usuario(nombre, apellido, edad, email, telefono,
                calle, ciudad, estado, pais, codigo_postal,
                fecha_nacimiento, nombre_usuario, contraseña):
    # ¡Demasiados parámetros individuales!
    pass
```

Bueno (Parámetros agrupados):
```python
def crear_usuario(info_personal, info_contacto, direccion):
    # Los parámetros están agrupados lógicamente
    info_personal = {
        'nombre': nombre,
        'apellido': apellido,
        'fecha_nacimiento': fecha_nacimiento,
        'nombre_usuario': nombre_usuario
    }
    # ¡Mucho más limpio!
    pass
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás una función que crea cuentas de usuario
2. La función `create_user_account` tiene demasiados parámetros! Tiene:
   - Información básica (nombre, apellido)
   - Información de contacto (email, teléfono)
   - Información de dirección (calle, ciudad, estado, código postal)
   - Preferencias (idioma, notificaciones, zona horaria)

3. Tu trabajo es:
   - Agrupar parámetros relacionados en diccionarios/objetos
   - Reducir el número de parámetros
   - Hacer que la firma de la función sea más limpia
   - Mantener toda la misma funcionalidad

## Resultado Esperado 🎯

Cuando termines:
- La función debe tener menos parámetros (apunta a 3-4)
- Los parámetros deben estar agrupados lógicamente
- Todos los mismos datos deben seguir siendo procesados
- El código debe ser más fácil de llamar y mantener

## Pistas 💡

- Busca parámetros que naturalmente van juntos
- Crea grupos de parámetros significativos
- Usa diccionarios para mantener datos relacionados
- Piensa en qué tiene sentido agrupar
- Prueba que la función siga funcionando con todos los datos

## Valida tu conocimiento 🤓

1. ¿Cuál es el principal problema de tener demasiados parámetros en una función?

    - [x] Hace que la función sea más difícil de usar y más propensa a errores
    - [ ] Python tiene un límite en el número de parámetros
    - [ ] Hace que la función se ejecute más lento
    - [ ] Los parámetros usan demasiada memoria

2. ¿Cuál es la mejor manera de manejar múltiples parámetros relacionados?

    - [ ] Usar valores predeterminados para todos ellos
    - [x] Agruparlos en un diccionario u objeto
    - [ ] Hacerlos todos parámetros opcionales
    - [ ] Crear una función separada para cada parámetro

¿Listo para limpiar esos parámetros? ¡Adelante! 🎯
