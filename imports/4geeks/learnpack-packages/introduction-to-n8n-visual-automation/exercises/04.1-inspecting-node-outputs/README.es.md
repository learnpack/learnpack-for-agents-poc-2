# 04.1 Inspeccionando las Salidas de los Nodos

Ejecutar tu flujo de trabajo en n8n es donde tu automatización cobra vida. Una vez que haces clic en el botón **Ejecutar Flujo de Trabajo**, cada nodo tendrá un borde coloreado que muestra su estado:

- **Verde**: Nodo ejecutado con éxito
- **Rojo**: Nodo encontró un error
- **Gris**: Nodo no fue ejecutado (no está en la ruta actual)

## Explorando el Panel de Ejecución

Cuando ejecutas tu flujo de trabajo, debería abrirse un panel inferior que te muestra los detalles de la ejecución. Si no es así, haz clic en la pequeña flecha en la parte inferior izquierda de la ventana.

Haz clic en cualquier nodo en el panel de ejecución para inspeccionar sus datos. Verás dos pestañas:

- **Entrada**: Los datos que el nodo recibió
- **Salida**: Los datos que el nodo produjo

Las salidas se muestran en formato de tabla, llamada **Esquema**, que presenta los datos en un diseño visualmente agradable.

### Ejemplo de Salida

Para seguir el ejemplo, crea un flujo de trabajo rápido de dos nodos: un **Disparador Manual** que alimenta un nodo **Editar Campos** que establece tres campos — `name` = "Alex", `status` = "Activo", y `score` = 95. Ejecútalo y abre la salida del nodo Editar Campos:

![/.learn/assets/my-workflow-n8n-12-10-2025_04_26_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_26_pm.png)

Aquí:

- **name**, **status**, y **score** son claves (nombres de campo)
- "Alex", "Activo", y 95 son sus valores correspondientes

Entender esta estructura es esencial porque los nodos posteriores usan estos datos para tomar decisiones o realizar acciones.

## Otras Vistas en el Panel de Ejecución

Además de la vista predeterminada **Esquema**, el panel de ejecución también ofrece dos formas adicionales para inspeccionar los datos de salida del nodo:

- **Vista de Tabla**: Muestra los datos de salida como una tabla, con cada campo en su propia columna — útil para escanear muchos ítems a la vez.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_22_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_22_pm.png)

- **Vista JSON**: Muestra la estructura JSON completa con objetos anidados y arreglos, útil para entender jerarquías de datos complejas.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_27_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_27_pm.png)

Puedes cambiar entre estas vistas usando las pestañas en la parte superior del panel de salida. Elegir la vista correcta te ayuda a encontrar y entender rápidamente los datos que producen tus nodos.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_29_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_29_pm.png)

## Referenciando Datos de Nodos Anteriores

En n8n, los datos fluyen de un nodo al siguiente a medida que se ejecuta el flujo de trabajo. Cada nodo procesa sus datos de entrada y produce datos de salida, que luego se pasan a los nodos conectados aguas abajo.

### Cómo se Propagan los Datos

- Cuando un nodo termina su ejecución, produce datos en formato JSON.
- Esta salida se convierte en la entrada para el/los siguiente(s) nodo(s) conectado(s).
- Los nodos pueden acceder a estos datos usando expresiones como `{{ $json.fieldName }}` para referenciar dinámicamente valores de nodos anteriores, donde `fieldName` es el nombre del campo que quieres referenciar.

### Arrastrar y Soltar Valores en Nodos Concurrentes

n8n ofrece una función conveniente de arrastrar y soltar para mapear datos entre nodos, especialmente útil cuando se trabaja con nodos concurrentes o paralelos:

1. En el panel de configuración del nodo, puedes arrastrar un valor desde los datos de salida de un nodo anterior.
2. Suéltalo en el campo de entrada del nodo actual donde quieres usar ese valor.
3. n8n crea automáticamente la expresión correcta para referenciar esos datos.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_40_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_40_pm.png)

Esto indica a n8n que obtenga dinámicamente el valor de **name** cuando el flujo de trabajo se ejecute y simplifica la construcción de flujos complejos haciendo las conexiones de datos intuitivas y reduciendo la escritura manual de expresiones.

Al entender la propagación de datos y usar el mapeo de arrastrar y soltar, puedes construir flujos de trabajo dinámicos que reaccionan y manipulan datos a través de múltiples nodos de manera eficiente.

## Práctica

Prueba este ejercicio para ver la referencia de datos en acción:

1. Añade un segundo nodo **Editar Campos** después del que establece `name`, `status` y `score`.
2. En su configuración, añade un campo que construya un saludo a partir del `name` del nodo anterior:
   - Nombre del Campo: `name`
   - Valor: `Hola, {{ $json.name }}`

![/.learn/assets/my-workflow-n8n-12-10-2025_04_42_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_42_pm.png)

3. Ejecuta el flujo de trabajo nuevamente.
4. Inspecciona la salida de este nuevo nodo Editar Campos en el panel de ejecución.

En la vista JSON de salida, deberías ver:

![/.learn/assets/my-workflow-n8n-12-10-2025_04_44_pm-1.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_44_pm-1.png)

Esto confirma que el nodo Editar Campos usó exitosamente el `name` del nodo anterior para construir el valor `Hola, Alex`.