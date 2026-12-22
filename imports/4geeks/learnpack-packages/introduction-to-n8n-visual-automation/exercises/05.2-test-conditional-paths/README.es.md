# 05.2 Probar Rutas Condicionales

Exploremos cómo se comporta tu flujo de trabajo condicional con diferentes valores de entrada y condiciones del nodo IF. Esta prueba práctica te ayudará a entender cómo n8n dirige la ejecución del flujo de trabajo según tu lógica.

## Experimentando con Valores de Entrada

Abre tu **Flujo de Trabajo de Verificación de Número** en n8n, que incluye:
- Un nodo **Disparador Manual**
- Un nodo **Editar Campos** con un campo numérico llamado `value`
- Un nodo **IF** que verifica si `value` es mayor que 5

### Pasos para Probar:

1. Haz clic en el nodo **Editar Campos** y cambia el campo **value** a diferentes números.
2. Haz clic en el botón **Ejecutar Flujo de Trabajo** (arriba a la derecha).
3. Observa el panel de ejecución en la parte inferior:
   - El nodo IF se resaltará en verde en la ruta de salida **True** o **False**, mostrando qué rama se ejecutó.
   - Haz clic en el nodo Editar Campos conectado a la ruta ejecutada para ver sus datos de salida.

### Prueba Estos Valores:

- **Value = 3**: Se ejecuta la ruta **False** porque 3 no es mayor que 5.
- **Value = 7**: Se ejecuta la ruta **True** ya que 7 es mayor que 5.
- **Value = 5**: Se ejecuta la ruta **False** porque 5 no es estrictamente mayor que 5.

```json
// Ejemplo de salida cuando se ejecuta la ruta True
{
  "result": "El número es mayor que 5"
}
```

```json
// Ejemplo de salida cuando se ejecuta la ruta False
{
  "result": "El número es 5 o menor"
}
```

## Modificando la Condición del Nodo IF

Prueba cambiar la condición del nodo IF de **mayor que (>)** a **mayor o igual (>=)** y prueba con el valor 5 nuevamente. Observa cómo cambia la ejecución de la ruta:

- Con **>= 5**, el valor 5 ahora seguirá la ruta **True**.

Esto demuestra cómo pequeños cambios en las condiciones afectan la ramificación del flujo de trabajo.

## Por Qué Esto Importa

Al experimentar con diferentes valores y condiciones, ganas confianza para diseñar flujos de trabajo que reaccionen correctamente a los datos. Esta habilidad es esencial para automatizaciones del mundo real como la priorización de tareas o la validación de entradas de usuario.