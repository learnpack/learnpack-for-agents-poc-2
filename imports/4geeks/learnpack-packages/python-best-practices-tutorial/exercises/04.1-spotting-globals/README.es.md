# Detectando Variables Globales 🔍

¡Hola! Vamos a aprender cómo detectar variables globales y entender por qué pueden causar problemas.

## ¿Qué son las Variables Globales? 🌍

Las variables globales son como notas en un tablón de anuncios compartido:
- Cualquiera puede leerlas
- Cualquiera puede cambiarlas
- Es difícil llevar un registro de quién hizo qué

## ¿Por Qué Son Problemáticas? 🤔

1. Hacen que el código sea difícil de probar
2. Pueden cambiar inesperadamente
3. Crean dependencias ocultas
4. Hacen que el código sea más difícil de entender

## Ejemplo de un Problema 📝

Imagina que tienes un juego con una puntuación global:
```python
puntuacion = 0

def jugador_1_anota():
    global puntuacion
    puntuacion += 10

def jugador_2_anota():
    global puntuacion
    puntuacion += 5

# ¿Qué pasa si ambos jugadores anotan al mismo tiempo? 😱
# ¿Qué puntuación se cuenta primero?
```

## Tu Tarea 🎯

Mira app.py - es un juego simple que usa variables globales.
¿Puedes detectar todos los problemas que esto podría causar?

Recuerda: El buen código debe ser:
- Fácil de probar
- Fácil de entender
- Predecible
- Autocontenido

## Valida tu conocimiento 🤓

1. ¿Por qué se consideran perjudiciales las variables globales?

    - [x] Crean comportamiento impredecible y hacen que el código sea más difícil de probar
    - [ ] Usan más memoria que las variables locales
    - [ ] Las variables globales se ejecutan más lento que las locales
    - [ ] Python no admite oficialmente variables globales

2. ¿Cuál de estos es un signo de que el código está usando globales de manera incorrecta?

    - [ ] El código tiene demasiadas funciones
    - [ ] El código usa demasiadas variables
    - [x] Múltiples funciones modifican la misma variable sin una propiedad clara
    - [ ] El código usa la palabra clave 'global' una vez

¿Listo para detectar esas globales problemáticas? ¡Adelante! 🔍
