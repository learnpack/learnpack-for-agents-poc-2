# 02 Tu primer commit

Hacer un commit tiene dos pasos: elegir qué cambios entran y guardar la foto.

```bash
git add envios.py
git commit -m "Calcula el peso total de cada envío"
```

- `git add` pone el archivo en el **área de preparación**: la lista de lo que entrará en el próximo commit.
- `git commit -m` guarda la foto con su mensaje.
- `git status` te muestra, en cualquier momento, qué cambió y qué está preparado.

## Un buen mensaje

El mensaje es para la persona que lea la historia dentro de seis meses, que muchas veces eres tú. Compara:

- "cambios"
- "Calcula el peso total de cada envío"

El segundo dice qué hace el cambio. Así, cuando algo falle, encuentras rápido dónde empezó.
