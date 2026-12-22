# 01.3 Comienza tu primer flujo de trabajo en n8n

Crear tu primera automatización en n8n es como dar vida a tus diagramas. Construyamos un flujo de trabajo simple que comience manualmente y produzca datos, sentando las bases para todas tus futuras automatizaciones.

## Paso 1: Comienza con un lienzo en blanco
- Abre n8n y haz clic en **Nuevo flujo de trabajo**.
- Verás un lienzo en blanco listo para tus nodos.
- Haz clic en el título del flujo de trabajo en la parte superior izquierda (comienza como "Mi flujo de trabajo") y cámbialo a **Hola Flujo de Trabajo**, para que puedas encontrarlo y abrirlo más tarde.

![/.learn/assets/workflows-n8n-12-10-2025_03_20_pm.png](/.learn/assets/workflows-n8n-12-10-2025_03_20_pm.png) 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_21_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_21_pm.png)

## Paso 2: Añade un nodo de activación manual
- Haz clic en el botón **+ Añadir primer paso** en el lienzo.
- Busca **Activador Manual** y selecciónalo.
- Este nodo inicia tu flujo de trabajo cuando haces clic en **Ejecutar flujo de trabajo**.

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_23_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_23_pm.png)

## Paso 3: Añade un nodo Editar Campos conectado al Activador Manual
- Pasa el cursor sobre el nodo Activador Manual.
- Haz clic en el pequeño botón **+** en su lado derecho.
- Busca **Editar Campos** y selecciónalo.

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_25_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_25_pm.png)

## Paso 4: Configura el nodo Editar Campos para crear datos
- Haz clic en el nodo Editar Campos para abrir su panel de configuración a la derecha.
- Haz clic en **Añadir campo** y elige **Cadena**.
- Establece el nombre del campo como **name** y el valor con tu nombre (por ejemplo, "Luis").
- Haz clic en **Añadir campo** nuevamente, elige **Cadena**.
- Establece el nombre del campo como **status** y el valor como **Hola Mundo**.
- Presiona `Esc` en tu teclado o haz clic en **Volver al lienzo** en la parte superior izquierda para cerrar el editor.

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_33_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_33_pm.png) 

![/.learn/assets/workflow-automation-n8n-12-10-2025_03_34_pm.png](/.learn/assets/workflow-automation-n8n-12-10-2025_03_34_pm.png)

## Paso 5: Asegúrate de que los nodos estén conectados
- Si no están conectados, arrastra desde el punto de salida del Activador Manual (lado derecho) hasta el punto de entrada del nodo Editar Campos (lado izquierdo).

## Paso 6: Ejecuta el flujo de trabajo
- Haz clic en el gran botón **Ejecutar flujo de trabajo** en el centro o la parte inferior derecha.
- Espera un momento a que aparezca el panel de ejecución en la parte inferior.

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_39_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_39_pm.png)

## Paso 7: Inspecciona la salida
- En el panel de ejecución, haz clic en el nodo Editar Campos.
- Deberías ver una salida similar a esta:

![/.learn/assets/my-workflow-2-n8n-12-10-2025_03_42_pm.png](/.learn/assets/my-workflow-2-n8n-12-10-2025_03_42_pm.png)

Esto confirma que tu flujo de trabajo creó y pasó los datos correctamente.

## Entendiendo la secuencia de eventos que llevan a la salida

Cuando ejecutas tu flujo de trabajo, varias cosas ocurren en orden:

1. **Activación del Activador Manual**: Al hacer clic en el botón **Ejecutar flujo de trabajo** se activa el nodo Activador Manual, que actúa como punto de inicio.
2. **Propagación de la señal**: El Activador Manual envía una señal al nodo Editar Campos conectado, indicándole que comience a procesar.
3. **Creación de datos en el nodo Editar Campos**: El nodo Editar Campos usa la configuración que proporcionaste (campos como `name` y `status`) para crear un objeto de datos.
4. **Paso de datos**: Este objeto de datos se pasa a lo largo del flujo de trabajo, haciéndolo disponible para cualquier nodo siguiente.
5. **Visualización en el panel de ejecución**: La salida del nodo Editar Campos se muestra en el panel de ejecución en la parte inferior, mostrando los datos creados durante la ejecución.

Esta secuencia asegura que tu flujo de trabajo se ejecute de manera controlada, comenzando desde un activador, procesando datos y finalmente mostrando los resultados para que los inspecciones.

## Sugerencias para practicar
- Cambia los valores de **name** y **status** y vuelve a ejecutar.
- Añade un tercer campo, como **timestamp** con un valor de cadena (por ejemplo, "8:00 AM").
- Añade un segundo nodo Editar Campos después del primero para crear datos adicionales.
- Renombra los nodos haciendo clic en sus etiquetas y editando en el panel de configuración.

Cada uno de estos pequeños cambios refuerza el mismo ciclo básico: activar, crear datos, ejecutar, inspeccionar, que es el patrón que seguirá cada flujo de trabajo que construyas a partir de aquí.