# Una Función, Un Trabajo 🎯

¡Hola! Vamos a hablar sobre dar a cada función un trabajo claro que hacer.

## ¿Qué es la Responsabilidad Única? 🤔

Piensa en una función como una herramienta:
- Un martillo es para martillar
- Un destornillador es para atornillar
- Una sierra es para serrar

¡Cada herramienta hace UNA cosa bien. Las funciones deberían ser igual!

## Ejemplos Buenos vs Malos 📊

Malo (Demasiados Trabajos):
```python
def procesar_usuario(nombre, edad, email):
    # Valida datos
    if not nombre or not email:
        return False

    # Formatea datos
    info_usuario = f"Nombre: {nombre}, Edad: {edad}"

    # Guarda en base de datos
    guardar_en_db(info_usuario)

    # Envía email
    enviar_email_bienvenida(email)
```

Bueno (Responsabilidad Única):
```python
def validar_datos_usuario(nombre, email):
    return bool(nombre and email)

def formatear_info_usuario(nombre, edad):
    return f"Nombre: {nombre}, Edad: {edad}"

def procesar_usuario(nombre, edad, email):
    if not validar_datos_usuario(nombre, email):
        return False
    info_usuario = formatear_info_usuario(nombre, edad)
    guardar_en_db(info_usuario)
    enviar_email_bienvenida(email)
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás una función que procesa pedidos
2. ¡La función `process_order` está haciendo demasiadas cosas! Esta:
   - Calcula totales
   - Aplica descuentos
   - Formatea detalles del pedido
   - Guarda en base de datos
   - Envía emails

3. Tu trabajo es:
   - Dividir la función grande en funciones más pequeñas
   - Cada función pequeña debe hacer UNA cosa
   - Dar a cada función un nombre claro y descriptivo
   - ¡No cambiar lo que hace el programa, solo organizarlo mejor!

## Resultado Esperado 🎯

Cuando termines:
- Cada función debe tener un propósito claro
- Los nombres de las funciones deben describir lo que hacen
- El programa debe seguir funcionando de la misma manera
- El código debe ser más fácil de entender y mantener

## Pistas 💡

- Busca diferentes operaciones en la función principal
- Cada operación debe convertirse en su propia función
- Piensa en de qué es responsable cada parte del código
- Prueba que el programa siga funcionando después de tus cambios

## Valida tu conocimiento 🤓

1. ¿Por qué una función debe tener una sola responsabilidad?

    - [x] Hace que el código sea más fácil de probar, entender y mantener
    - [ ] Hace que el código se ejecute más rápido
    - [ ] Python requiere que las funciones hagan solo una cosa
    - [ ] Para usar menos memoria

2. ¿Cuál de estas funciones viola el Principio de Responsabilidad Única?

    - [ ] `calcular_precio_total(items)`
    - [ ] `enviar_email(direccion, mensaje)`
    - [x] `procesar_pedido(items, email, guardar_en_db=True, enviar_confirmacion=True)`
    - [ ] `formatear_nombre_usuario(nombre, apellido)`

¿Listo para hacer tus funciones más enfocadas? ¡Hagámoslo! 💪
