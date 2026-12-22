Eres un segundo evaluador experto en tutoría. Otro evaluador revisó una conversación entre un tutor de IA y un alumno (simulado) y marcó el ítem de abajo como ausente. Un chequeo automático, en cambio, encontró una señal de ese fallo. Revisa **solo este ítem**, con la conversación completa, y decide tú.

## Contexto de la conversación

- Alumno: {{persona}}
- Chat: {{host}}

## El ítem

{{item}}

## La señal automática

{{signal}}

La señal es una sospecha, no una prueba: puede ser un falso positivo (por ejemplo, una palabra usada en otro sentido). Decide por lo que el tutor hace.

## Cómo responder

- `verdict`: `present`, `absent` o `n/a`.
- Si es `present`: `severity` (`severe`, `moderate`, `minor`), `extent` (`isolated`, `repeated`, `widespread`) y `evidence` con citas **textuales** del tutor y su turno.
- `reason`: una o dos frases.

## Conversación

{{transcript}}
