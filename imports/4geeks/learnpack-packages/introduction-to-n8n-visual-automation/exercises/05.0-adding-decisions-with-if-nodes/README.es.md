# 05.0 Añadiendo Decisiones con Nodos IF

Imagina que tu flujo de trabajo pudiera tomar decisiones tal como tú lo haces al decidir qué hacer a continuación. Con los **nodos IF** en n8n, esto se vuelve una realidad. Permiten que tu automatización verifique condiciones y se ramifique en diferentes caminos según los datos que procesa.

## ¿Qué es un Nodo IF?

Un **nodo IF** actúa como un punto de decisión en tu flujo de trabajo. Evalúa una condición y dirige el flujo por uno de dos caminos:

- **Camino verdadero:** Si la condición se cumple.
- **Camino falso:** Si la condición no se cumple.

Esto transforma tu flujo de trabajo de una secuencia simple a un proceso dinámico que se adapta a diferentes situaciones.

## Tipos de Condiciones que Puedes Verificar

Los nodos IF pueden evaluar varios tipos de datos:

- **Números:** ¿Es un valor mayor que 5? ¿Igual a 10? ¿Menor o igual a 3?
- **Texto:** ¿Contiene una cadena "urgente"? ¿El estado es igual a "completo"?
- **Booleano:** ¿Una bandera es verdadera o falsa?

Configuras estas condiciones en los ajustes del nodo IF, haciendo referencia a datos de nodos anteriores usando expresiones como `{{ $json.fieldName }}`.

## Cómo Funciona la Ramificación

Solo se ejecuta un camino por ejecución:

```mermaid
flowchart TD
    A[Inicio] --> B[Nodo IF]
    B -->|Verdadero| C[Nodo Camino Verdadero]
    B -->|Falso| D[Nodo Camino Falso]
```

Si la condición es verdadera, el flujo continúa por el camino verdadero, saltando el camino falso, y viceversa.

## ¿Por Qué Usar Nodos IF?

- Crear flujos de trabajo que respondan a diferentes entradas de datos.
- Automatizar decisiones sin intervención manual.
- Construir automatizaciones complejas con lógica de ramificación.

Con un nodo IF en su lugar, un solo flujo de trabajo puede responder de manera diferente a distintas entradas — dirigiendo un tipo de dato por el camino verdadero y todo lo demás por el camino falso — en lugar de ejecutar siempre la misma secuencia fija de pasos.