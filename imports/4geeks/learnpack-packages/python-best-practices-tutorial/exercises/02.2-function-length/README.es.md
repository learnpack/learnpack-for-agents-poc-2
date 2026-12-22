# Mantén Tus Funciones Cortas y Simples 📏

¡Hola! Vamos a hablar sobre por qué las funciones más cortas son mejores funciones.

## ¿Por Qué Mantener las Funciones Cortas? 🤔

Piensa en leer un libro:
- Los capítulos cortos son más fáciles de leer
- Los capítulos cortos son más fáciles de entender
- Los capítulos cortos son más fáciles de recordar

¡Lo mismo es cierto para las funciones!

## ¿Qué Hace que una Función Sea Demasiado Larga? 📏

Una función podría ser demasiado larga si:
- Se extiende más allá de tu pantalla
- Hace más de una cosa principal
- Tiene demasiados bloques anidados
- Es difícil de entender de un vistazo

## Ejemplos Buenos vs Malos 📊

Malo (Función Larga):
```python
def procesar_datos():
    # Procesar entrada
    datos = []
    for i in range(100):
        datos.append(i)

    # Transformar datos
    transformados = []
    for item in datos:
        if item % 2 == 0:
            transformados.append(item * 2)

    # Calcular estadísticas
    total = sum(transformados)
    promedio = total / len(transformados)

    # Generar reporte
    print("Reporte de Datos")
    print("--------------")
    print(f"Total: {total}")
    print(f"Promedio: {promedio}")
    # ... 30 líneas más de código
```

Bueno (Funciones Cortas):
```python
def recolectar_datos():
    return [i for i in range(100)]

def transformar_datos(datos):
    return [item * 2 for item in datos if item % 2 == 0]

def calcular_estadisticas(datos):
    total = sum(datos)
    return {'total': total, 'promedio': total / len(datos)}

def generar_reporte(stats):
    print("Reporte de Datos")
    print("--------------")
    print(f"Total: {stats['total']}")
    print(f"Promedio: {stats['promedio']}")
```

## Tu Tarea 🎯

1. Abre `app.py` - encontrarás una función larga que procesa calificaciones de estudiantes
2. La función `process_student_grades` es demasiado larga! Esta:
   - Calcula calificaciones individuales
   - Rastrea estudiantes aprobados/reprobados
   - Genera reportes individuales
   - Calcula estadísticas de la clase
   - Imprime varios reportes

3. Tu trabajo es:
   - Dividir la función larga en funciones más pequeñas
   - Cada función debe estar enfocada y ser fácil de entender
   - Dar a cada función un nombre claro
   - Asegurarte de que toda la funcionalidad original siga funcionando

## Resultado Esperado 🎯

Cuando termines:
- Cada función debe caber en tu pantalla sin necesidad de desplazarte
- Cada función debe ser fácil de entender
- El programa debe seguir calculando y mostrando toda la misma información
- El código debe estar más organizado y ser más mantenible

## Pistas 💡

- Busca diferentes operaciones en la función principal
- Agrupa cálculos relacionados
- Separa el procesamiento de datos de la impresión
- Usa nombres descriptivos para las funciones
- Prueba que todos los cálculos sigan funcionando correctamente

## Valida tu conocimiento 🤓

1. ¿Qué es una buena señal de que una función podría ser demasiado larga?

    - [x] Necesitas desplazarte para ver la función completa
    - [ ] Tiene más de un parámetro
    - [ ] Contiene un bucle
    - [ ] Usa declaraciones print

2. ¿Por qué las funciones más cortas son generalmente mejores?

    - [ ] Usan menos memoria
    - [ ] Se ejecutan más rápido
    - [x] Son más fáciles de entender y probar
    - [ ] Python tiene un límite en la longitud de las funciones

¿Listo para hacer tus funciones más cortas y claras? ¡Vamos! 🚀
