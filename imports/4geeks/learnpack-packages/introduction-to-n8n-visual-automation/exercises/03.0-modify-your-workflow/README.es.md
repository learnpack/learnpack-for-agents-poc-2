# 03.0 Modifica tu flujo de trabajo

Mejoremos tu "Hello Workflow" modificando los valores de datos y agregando un segundo nodo Edit Fields para profundizar en tu comprensión de cómo los datos fluyen a través de múltiples nodos en n8n.

## Paso 1: Abre tu "Hello Workflow" existente
- En n8n, localiza y abre el flujo de trabajo que creaste previamente llamado **Hello Workflow**.
- Deberías ver dos nodos conectados: **Manual Trigger** y **Edit Fields**.

## Paso 2: Modifica el primer nodo Edit Fields
- Haz doble clic en el nodo **Edit Fields** para abrir su panel de configuración.
- Localiza los campos existentes:
  - **name**
  - **status**
- Cambia el valor de **name** a tu nombre real, por ejemplo, "Alex".
- Cambia el valor de **status** a **¡La primera automatización funciona!**.

## Paso 3: Ejecuta e inspecciona
- Haz clic en el botón **Execute Workflow**.
- Espera a que aparezca el panel de ejecución en la parte inferior.
- Haz clic en el nodo **Edit Fields** en el panel de ejecución.
- Confirma que la salida refleje tus valores actualizados.

## Paso 4: Agrega un segundo nodo Edit Fields
- Pasa el cursor sobre el lado derecho del primer nodo Edit Fields.
- Haz clic en el pequeño botón **+** que aparece.
- Busca **Edit Fields** y selecciónalo.
- Aparecerá un nuevo nodo Edit Fields conectado al primero.

![/.learn/assets/modify-canvas-n8n.png](/.learn/assets/modify-canvas-n8n.png)

## Paso 5: Configura el segundo nodo Edit Fields
- Haz clic en el nuevo nodo Edit Fields para abrir su panel de configuración.
- Haz clic en **Add Field** dos veces para agregar dos nuevos campos.
- Para el primer campo:
  - Tipo: **String**
  - Nombre: **task**
  - Valor: **Aprender n8n**
- Para el segundo campo:
  - Tipo: **String**
  - Nombre: **priority**
  - Valor: **Alta**

## Paso 6: Ejecuta y observa múltiples salidas
- Haz clic en **Execute Workflow** nuevamente.
- En el panel de ejecución, haz clic en el primer nodo Edit Fields para ver su salida.
- Luego haz clic en el segundo nodo Edit Fields para ver su salida.
- Observa que cada nodo produce su propia entrada en la tabla de datos de forma independiente.

![/.learn/assets/modify-multiple-outputs-n8n.png](/.learn/assets/modify-multiple-outputs-n8n.png)

## Paso 7: Renombra los nodos para mayor claridad
- Haz clic en el primer nodo Edit Fields.
- En la parte superior del panel de configuración, cámbiale el nombre a **Crear información de usuario**.
- Haz clic en el segundo nodo Edit Fields y cámbiale el nombre a **Crear información de tarea**.

![/.learn/assets/modify-rename-node-n8n.png](/.learn/assets/modify-rename-node-n8n.png)

## Paso 8: Ejecución final
- Ejecuta el flujo de trabajo una vez más.
- El panel de ejecución ahora muestra nodos con nombres descriptivos.
- Las salidas permanecen como se esperaba, ayudándote a seguir claramente el flujo de datos.

---

Este proceso te enseña cómo extender flujos de trabajo agregando nodos y gestionando múltiples salidas, un patrón común en automatizaciones del mundo real. Por ejemplo, Instagram podría cargar primero la información del usuario y luego obtener las publicaciones por separado, cada paso produciendo sus propios datos.

Prueba a experimentar agregando más campos o nodos Edit Fields adicionales para representar otros datos, como marcas de tiempo o estados, para profundizar tu comprensión del flujo de datos en n8n.