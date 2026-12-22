---
readingTime:
  minutes: 1.73
  words: 433
fkglResult: 7.96
---

# 06.0 Mini Proyecto Ordenador de Tareas Urgentes

Construir tu propio flujo de trabajo **Ordenador de Tareas Urgentes** es una forma poderosa de ir más allá de la teoría y crear una herramienta que priorice y gestione activamente las tareas basándose en condiciones reales. Este proyecto te ayudará a traducir la lógica de decisión en una automatización funcional que enruta tareas dinámicamente, haciendo tu trabajo más eficiente.

## Resumen de la Estructura del Flujo de Trabajo

```mermaid
flowchart TD
    A[Disparador Manual] --> B[Editar Campos: Crear Tarea]
    B --> C[SI: Verificar Urgencia]
    C -->|Verdadero| D[Editar Campos: Acción Urgente]
    C -->|Falso| E[Editar Campos: Acción Normal]
```

- **Disparador Manual**: Inicia el flujo de trabajo manualmente
- **Editar Campos: Crear Tarea**: Define los detalles de la tarea
- **SI: Verificar Urgencia**: Decide si la tarea es urgente
- **Editar Campos: Acción Urgente**: Acciones para tareas urgentes
- **Editar Campos: Acción Normal**: Acciones para tareas de prioridad normal

## Instrucciones Paso a Paso

1. **Crear un Nuevo Flujo de Trabajo**
   - Nómbralo "Ordenador de Tareas Urgentes"

2. **Agregar un Nodo de Disparador Manual**
   - Esto iniciará tu flujo de trabajo manualmente.

3. **Agregar un nodo Editar Campos llamado "Crear Tarea"**
   - Añade campos:
     - `task` (Cadena): p.ej., "Corregir error crítico"
     - `priority` (Cadena): p.ej., "Alta"
     - `dueHours` (Número): p.ej., 2

4. **Agregar un Nodo SI llamado "Verificar Urgencia"**
   - En el desplegable de operador, elige el tipo `#` (Número)
   - Primer campo de valor: `{{ $json.dueHours }}` (referencia al campo dueHours)
   - Operación: Es menor que
   - Segundo campo de valor: 4

5. **Agregar un nodo Editar Campos en la ruta VERDADERA llamado "Acción Urgente"**
   - Campos:
     - `action`: "URGENTE: Manejar inmediatamente"
     - `alert`: "Enviar notificación al equipo"

6. **Agregar un nodo Editar Campos en la ruta FALSA llamado "Acción Normal"**
   - Campos:
     - `action`: "Prioridad normal: Programar para más tarde"
     - `alert`: "Agregar a la lista diaria de tareas"

7. **Conectar todos los nodos correctamente**

8. **Ejecutar y Verificar**
   - Ejecuta el flujo de trabajo y verifica que la ruta VERDADERA se ejecute cuando `dueHours` sea menor que 4.
   - Inspecciona los datos de salida en el panel de ejecución.

## Pruebas de tu Flujo de Trabajo

Prueba estas variaciones:

- **Muy Urgente**: Establece `dueHours` a 1, ejecuta y confirma que se ejecute la ruta VERDADERA.
- **No Urgente**: Establece `dueHours` a 24, ejecuta y confirma que se ejecute la ruta FALSA.
- **Caso Límite**: Establece `dueHours` a 4, ejecuta y observa qué ruta se ejecuta y por qué.
- **Modificar Condición**: Cambia la condición SI a `<= 4`, establece `dueHours` a 4 y prueba de nuevo.

## Retos de Extensión

Si terminas temprano, prueba estos:

- Añade un segundo nodo SI en la ruta VERDADERA — **entre "Verificar Urgencia" y "Acción Urgente"** — para verificar si `priority` es "Alta" y crear una ruta extra urgente. Colocarlo allí mantiene disponible el campo `priority`, ya que el nodo "Acción Urgente" solo produce `action` y `alert`.
- Añade más detalles de la tarea como asignado o departamento y refiérete a ellos en los nodos de salida.
- Combina múltiples condiciones usando lógica AND.

Cualquiera que sea la extensión que intentes, el ordenador sigue un patrón que puedes reutilizar en cualquier lugar: crea datos, pruébalos con un nodo SI y deja que las rutas verdadera y falsa se encarguen desde ahí.