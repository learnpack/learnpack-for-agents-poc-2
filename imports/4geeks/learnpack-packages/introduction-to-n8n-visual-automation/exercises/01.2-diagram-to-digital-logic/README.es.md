# 01.2 Diagrama a Lógica Digital

Entender cómo tus diagramas de flujo de trabajo se traducen en la automatización digital de n8n es un paso crucial para dar vida a tus ideas. Cada forma en tu diagrama corresponde a un tipo específico de nodo en n8n, y las conexiones entre las formas se convierten en las rutas de flujo de datos.

## Mapeo de Formas del Diagrama a Nodos de n8n

Así es como los elementos comunes del diagrama se mapean a los componentes de n8n:

![/.learn/assets/excalidraw-whiteboard-12-10-2025_03_03_pm.png](/.learn/assets/excalidraw-whiteboard-12-10-2025_03_03_pm.png)

- **Rectángulo Redondeado (Inicio):** Se convierte en un nodo **Disparador Manual** que inicia el flujo de trabajo.
- **Rectángulo (Paso):** Se convierte en un **Nodo de Acción**, como un nodo **Editar Campos**, que realiza tareas o crea datos.
- **Diamante (Decisión):** Se convierte en un nodo **SI** que evalúa condiciones y ramifica el flujo de trabajo.
- **Flecha:** Representa una **Conexión** entre nodos, mostrando el flujo de datos.

## Ejemplo: Flujo de Trabajo de Rutina Matutina

Imagina un diagrama simple de rutina matutina:

```mermaid
flowchart TD
    Start([Despertar]) --> CheckTime[Verificar hora]
    CheckTime --> Late{¿Tarde?}
    Late -->|Sí| Skip[Omitir desayuno]
    Late -->|No| Make[Preparar desayuno]
```

1. **Despertar** (Rectángulo Redondeado) → Nodo Disparador Manual
2. **Verificar hora** (Rectángulo) → Nodo Fecha y Hora que proporciona la hora actual
3. **¿Tarde?** (Diamante) → Nodo SI que verifica si la hora es tarde
4. **Omitir desayuno** y **Preparar desayuno** (Rectángulos) → Nodos Editar Campos separados en las ramas falsa y verdadera del nodo SI

Esta estructura asegura que tu flujo de trabajo digital refleje con precisión la lógica de tu diagrama.

## Cómo se Traduce Esto a n8n

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_54_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_54_pm.png)

1. **Nodo Disparador Manual:** Este rectángulo redondeado con un ícono de cursor representa el punto de inicio del flujo de trabajo. Al hacer clic para ejecutar, inicia todo el proceso, similar a la acción "Despertar" que comienza tu día.
2. **Nodo Obtener hora actual:** El ícono de reloj indica un nodo Fecha y Hora que captura y almacena la hora actual como una variable. Estos datos están disponibles para que los nodos siguientes los referencien y usen en su lógica.
3. **Nodo ¿Tengo tiempo para desayunar?:** El ícono de flecha representa un nodo SI que evalúa una condición. Verifica los datos de hora del nodo anterior (usando expresiones como `{{ $json.time }}`) y se ramifica en dos caminos según si llegas tarde o no.
4. **Flujo conectado:** Las líneas verdes con etiquetas "1 elemento" muestran cómo los datos fluyen de un nodo a otro. Cada conexión transfiere información desde el punto de salida de un nodo al punto de entrada de otro, creando una secuencia lógica. El nodo SI se divide en dos ramas: "verdadero" conduce al camino "¡Sí!" (preparar desayuno) y "falso" al camino "No =(" (omitir desayuno).

Este mapeo uno a uno es lo que mantiene sincronizados un diagrama y su implementación en n8n: cada forma que dibujas tiene un contraparte directa en el lienzo, y cada flecha se convierte en una conexión real de datos entre nodos.