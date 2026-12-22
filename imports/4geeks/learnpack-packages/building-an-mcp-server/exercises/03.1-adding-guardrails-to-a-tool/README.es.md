---
readingTime:
  minutes: 0.55
  words: 138
fkglResult: 9.41
---

# 03.1 Añadiendo Barreras de Seguridad a una Herramienta

La herramienta `get_balance` devuelve datos sensibles de la cuenta, por lo que debe rechazar cualquier solicitud que no esté autorizada y sea válida antes de revelar un saldo. En este desafío añadirás esas barreras de seguridad.

**Tu tarea:** añade barreras de seguridad a la herramienta `get_balance` en `app.py` para que solo devuelva un saldo para un llamador autorizado que pregunte por una cuenta real.

- Valida el rol del llamador contra el conjunto permitido (`ALLOWED_ROLES`) y rechaza cualquier otro con un error seguro.
- Valida que el `account_id` solicitado exista en `ACCOUNTS` y rechaza cuentas desconocidas con un error seguro.
- Solo cuando ambas comprobaciones pasen, devuelve el saldo de esa cuenta.

**Resultado esperado:** un rol no autorizado y una cuenta desconocida devuelven cada uno un diccionario de error seguro, mientras que un llamador autorizado que pregunte por una cuenta real recibe el saldo de esa cuenta.
