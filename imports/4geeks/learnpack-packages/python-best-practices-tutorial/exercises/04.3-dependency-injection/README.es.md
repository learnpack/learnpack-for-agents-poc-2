# Inyección de Dependencias - ¡Una Mejor Manera! 💉

¡Hola! Vamos a aprender sobre la inyección de dependencias - un término elegante para una idea simple que nos ayuda a evitar variables globales.

## ¿Qué es la Inyección de Dependencias? 🤔

Piensa en ello como hacer un sándwich:
- Mala manera: Tomar ingredientes de toda la cocina (variables globales)
- Buena manera: Tener todos los ingredientes listos en tu mostrador antes de empezar (inyección de dependencias)

## ¿Por Qué Usar la Inyección de Dependencias? 📦

1. Hace que las pruebas sean más fáciles
2. Hace que el código sea más flexible
3. Hace que las dependencias sean claras
4. Evita el estado global

## Ejemplo 🎯

Malo (Usando Globales):
```python
DATABASE_URL = "sqlite:///app.db"

def guardar_usuario(usuario):
    # Usa DATABASE_URL global
    db = conectar_a_base_de_datos(DATABASE_URL)
    db.guardar(usuario)
```

Bueno (Usando Inyección de Dependencias):
```python
class BaseDeDatos:
    def __init__(self, url):
        self.url = url

    def guardar(self, datos):
        # Implementación de guardar aquí
        pass

def guardar_usuario(usuario, base_de_datos):
    # La base de datos se pasa como parámetro
    base_de_datos.guardar(usuario)

# Uso
db = BaseDeDatos("sqlite:///app.db")
guardar_usuario(datos_usuario, db)
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás un sistema de registro que usa variables globales
2. El código usa variables globales para:
   - Configuración de nivel de registro
   - Rutas de archivos
   - Opciones de configuración
   - Límites de tamaño

3. Tu trabajo es:
   - Crear una clase LogConfig para la configuración
   - Crear una clase Logger que use la configuración
   - Eliminar todas las variables globales
   - Pasar dependencias explícitamente
   - Mantener toda la funcionalidad de registro

## Resultado Esperado 🎯

Cuando termines:
- No más variables globales
- La configuración debe pasarse a Logger
- Todos los ajustes deben estar en LogConfig
- El sistema de registro debe seguir funcionando igual
- El código debe ser más fácil de probar y flexible

## Pistas 💡

- Piensa en qué configuraciones van juntas
- Considera de qué debe ser responsable cada clase
- Usa nombres significativos para los parámetros
- Prueba diferentes escenarios de registro
- Asegúrate de que el manejo de errores siga funcionando

## Valida tu conocimiento 🤓

1. ¿Cuál es el principal beneficio de la inyección de dependencias?

    - [x] Hace que el código sea más fácil de probar al permitir que las dependencias sean fácilmente reemplazadas
    - [ ] Hace que el código se ejecute más rápido
    - [ ] Reduce el uso de memoria
    - [ ] Es requerido por la guía de estilo de Python

2. Al usar inyección de dependencias, ¿dónde deberían almacenarse los valores de configuración?

    - [ ] En variables globales
    - [ ] Directamente en las funciones que los usan
    - [x] En objetos de configuración pasados a las clases que los necesitan
    - [ ] Solo en variables de entorno

¿Listo para inyectar algunas dependencias? ¡Vamos a limpiar ese código! 🚀
