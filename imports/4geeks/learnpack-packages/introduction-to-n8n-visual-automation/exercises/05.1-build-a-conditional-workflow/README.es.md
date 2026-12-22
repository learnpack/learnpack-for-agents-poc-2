# 05.1 Construir un Flujo de Trabajo Condicional

Pongamos en práctica tu conocimiento sobre nodos IF construyendo un flujo de trabajo condicional simple en n8n. Este flujo verificará si un número es mayor que 5 y dirigirá el flujo en consecuencia.

## Paso 1: Crear un Nuevo Flujo de Trabajo y Añadir un Disparador Manual
- Abre n8n y crea un nuevo flujo de trabajo.
- Nómbralo **Flujo de Comprobación de Número** — la lección 05.2 lo reabrirá con este nombre.
- Arrastra el nodo **Disparador Manual** al lienzo. Este nodo iniciará tu flujo de trabajo cuando hagas clic en **Ejecutar**.

## Paso 2: Añadir un nodo Edit Fields para Definir el Número
- Haz clic en el botón **+** al lado derecho del nodo Disparador Manual.
- Busca **Edit Fields** y selecciónalo.
- En el panel de configuración del nodo Edit Fields (lado derecho):
  - Haz clic en **Add Field** y elige **Number**.
  - Establece el nombre del campo como **value**.
  - Establece el valor en **7** (o cualquier número que quieras probar).

![/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm.png)

## Paso 3: Añadir un Nodo IF para Evaluar la Condición
- Haz clic en el botón **+** al lado derecho del nodo Edit Fields.
- Busca **IF** y selecciónalo.
- En el panel de configuración del nodo IF:
  - En el primer campo de valor, ingresa `{{ $json.value }}`. Esto hace referencia al número del nodo Edit Fields.
  - Abre el desplegable del operador y elige el tipo `#` (Número) — el valor predeterminado String no tiene la opción "es mayor que", por lo que seleccionar Número desbloquea las comparaciones numéricas.
  - Establece la operación en **es mayor que**.
  - En el segundo campo de valor, ingresa **5**.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm-1.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_52_pm-1.png)

## Paso 4: Añadir nodos Edit Fields para las Rutas Verdadera y Falsa
- Haz clic en el botón **+** en la salida verde (Verdadera) del nodo IF.
  - Añade un nodo Edit Fields.
  - Añade un campo **String** llamado **result** con el valor **El número es mayor que 5**.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_53_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_53_pm.png)

- Haz clic en el botón **+** en la salida roja (Falsa) del nodo IF.
  - Añade otro nodo Edit Fields.
  - Añade un campo **String** llamado **result** con el valor **El número es 5 o menor**.

## Paso 5: Ejecutar y Observar
- Haz clic en el botón **Ejecutar Flujo de Trabajo**.
- En el panel de ejecución en la parte inferior, observa qué ruta se ejecutó (nodos verdes).
- Haz clic en el nodo Edit Fields ejecutado para ver los datos de salida.

![/.learn/assets/my-workflow-n8n-12-10-2025_04_51_pm.png](/.learn/assets/my-workflow-n8n-12-10-2025_04_51_pm.png)

## Paso 6: Experimentar con Diferentes Valores
- Regresa al primer nodo Edit Fields.
- Cambia el campo **value** a diferentes números como **3**, **5** o **10**.
- Vuelve a ejecutar el flujo de trabajo cada vez.
- Observa cómo el nodo IF dirige el flujo a la ruta Verdadera o Falsa según el número.

Ahora has construido un flujo de trabajo condicional funcional que reacciona al número que recibe.