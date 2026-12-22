# Evitando Variables Globales 🌍

¡Bienvenido a la sección de variables globales! Vamos a aprender por qué las variables globales pueden ser complicadas y cómo evitarlas. 🎯

## ¿Por Qué Evitar Variables Globales? 🤔

Piensa en las variables globales como anuncios públicos en una escuela:
- Todos pueden escucharlos (acceder a ellos)
- Cualquiera puede cambiarlos
- Es difícil saber quién los cambió
- ¡Pueden causar confusión!

## Lo Que Aprenderás 📚

En esta sección, aprenderás:
1. Por qué las variables globales pueden causar problemas
2. Cómo usar parámetros de función en su lugar
3. Cómo gestionar el estado compartido correctamente
4. Mejores alternativas a las variables globales

## Reglas Clave 📜

1. Mantén las variables cerca de donde se usan
2. Pasa datos como parámetros a las funciones
3. Usa clases para gestionar el estado compartido
4. Haz que el flujo de datos sea claro y rastreable

## Ejemplos de Problemas con Globales 🚫

```python
puntuacion = 0  # Variable global

def actualizar_puntuacion():
    global puntuacion  # Esto hace que el código sea más difícil de probar y entender
    puntuacion += 10

def imprimir_puntuacion():
    print(f"Puntuación: {puntuacion}")  # Esta función depende de un estado global
```

## Mejor Enfoque ✅

```python
class EstadoJuego:
    def __init__(self):
        self.puntuacion = 0

    def actualizar_puntuacion(self):
        self.puntuacion += 10

    def imprimir_puntuacion(self):
        print(f"Puntuación: {self.puntuacion}")
```

## Cuestionario Rápido 🤓

1. ¿Cuál es el mayor problema al usar variables globales?

    - [x] Hacen que el código sea difícil de probar y mantener porque cualquier parte del programa puede cambiarlas
    - [ ] Usan más memoria que las variables locales
    - [ ] Hacen que el programa se ejecute más lento
    - [ ] Python desaconseja su uso en la guía de estilo

2. ¿Cuál es una mejor manera de compartir datos entre funciones?

    - [ ] Usar más variables globales
    - [x] Pasar datos como parámetros o usar atributos de clase
    - [ ] Usar variables de entorno
    - [ ] Almacenar todo en archivos

¿Listo para aprender más? ¡Empecemos con el primer ejercicio! 💪
