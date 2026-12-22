---
readingTime:
  minutes: 0.79
  words: 198
fkglResult: 6.21
---

# 06.1 Comprobación Final de Conocimientos

Selecciona la respuesta correcta para cada pregunta.

---

1. ¿Qué tipo de nodo en n8n se utiliza para iniciar un flujo de trabajo manualmente?

   - [ ] Nodo Edit Fields
   - [x] Nodo Manual Trigger
   - [ ] Nodo IF
   - [ ] Nodo Action

2. En n8n, ¿qué hace un nodo IF?

   - [ ] Crea nuevos campos de datos
   - [ ] Inicia el flujo de trabajo
   - [x] Verifica una condición y dirige el flujo de trabajo según verdadero o falso
   - [ ] Conecta dos nodos

3. ¿Cómo fluye la información entre nodos en un flujo de trabajo de n8n?

   - [ ] Los datos se crean solo al inicio y permanecen estáticos
   - [x] Cada nodo recibe entrada del nodo anterior, la procesa y produce salida para el siguiente nodo
   - [ ] Los datos fluyen aleatoriamente entre nodos
   - [ ] Los nodos no comparten datos

4. ¿Cuál es la forma correcta de referenciar datos de un nodo anterior en n8n?

   - [ ] $json.fieldName
   - [ ] {{ fieldName }}
   - [x] {{ $json.fieldName }}
   - [ ] $fieldName

5. Si la condición de un nodo IF es "value > 5" y el valor de entrada es 3, ¿qué camino se ejecuta?

   - [ ] Camino verdadero
   - [x] Camino falso
   - [ ] Ambos caminos
   - [ ] Ningún camino

6. ¿Cuál de las siguientes opciones describe mejor el propósito de un nodo Edit Fields?

   - [ ] Iniciar el flujo de trabajo
   - [ ] Verificar condiciones
   - [x] Crear o modificar campos de datos
   - [ ] Conectar nodos