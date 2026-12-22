# 04.0 Entendiendo el Flujo de Datos

Entender cómo se mueve la información a través de tus flujos de trabajo en n8n es esencial para crear automatizaciones potentes. Cada nodo en un flujo actúa como una estación: recibe datos, los procesa y luego pasa el resultado al siguiente nodo. Este flujo de datos es lo que hace que tu automatización funcione sin problemas de principio a fin.

## Cómo Fluye la Información en n8n

- **Entrada:** Cada nodo recibe datos de entrada del nodo anterior. Para el primer nodo, esto puede ser una señal de activación vacía.
- **Procesamiento:** El nodo realiza su tarea específica, como establecer valores, tomar decisiones o transformar datos.
- **Salida:** Después del procesamiento, el nodo produce datos de salida que se convierten en la entrada para el siguiente nodo.

Este patrón se repite en cada nodo, creando una cadena de transformaciones de datos que impulsan tu automatización.

## Visualizando el Flujo de Datos

Considera este flujo de trabajo simple:

```mermaid
flowchart TD
    A[Disparador Manual] --> B[Editar Campos]
    B --> C[Nodo IF]
    C -->|Verdadero| D[Editar Campos: Ruta Verdadera]
    C -->|Falso| E[Editar Campos: Ruta Falsa]
```

- El **Disparador Manual** inicia el flujo con un objeto de datos vacío.
- El nodo **Editar Campos** añade o modifica campos de datos.
- El **Nodo IF** evalúa una condición basada en los datos que recibió.
- Dependiendo de la condición, el flujo continúa por la ruta **Verdadera** o **Falsa**, cada una manejada por un nodo Editar Campos diferente.

Cada nodo recibe datos, los procesa y genera nuevos datos para el siguiente paso.

## Por Qué es Importante Entender el Flujo de Datos

Saber cómo fluye la información te ayuda a:

- Depurar flujos inspeccionando las entradas y salidas de los nodos.
- Diseñar flujos que reaccionen dinámicamente a diferentes datos.
- Construir automatizaciones complejas encadenando nodos lógicamente.

## Ejemplo: Automatización de Rutina Matutina

Imagina automatizar una rutina matutina:

1. **Disparador Manual:** Inicias el flujo.
2. **Editar Campos:** Establece la hora actual.
3. **Nodo IF:** Verifica si es antes de las 8 AM.
4. **Ruta Verdadera:** Prepara café.
5. **Ruta Falsa:** Omite el café.

Cada paso pasa datos al siguiente, tomando decisiones basadas en la información.