# Design Document — Endpoint POST /habilitados

## Overview

El endpoint `POST /habilitados` amplía la API Malla INF con una operación de consulta personalizada: dado el arreglo de códigos de cursos ya aprobados por un estudiante, devuelve la lista de cursos para los que el estudiante cumple todos los prerrequisitos y que aún no ha aprobado (es decir, cuyo `id` no aparece en `aprobados`).

La lógica es completamente stateless y de solo lectura: el servicio no persiste nada. Toda la información proviene de `repositorio.listar()`, que carga `data/cursos.json` una sola vez al arrancar el proceso.

La funcionalidad se implementa en un único archivo nuevo (`src/routes/habilitados.js`) siguiendo el mismo patrón establecido por `src/routes/cursos.js`. Se ajusta `src/app.js` para registrar la nueva ruta, limitar el tamaño del cuerpo y mejorar el manejo de errores (cuerpo JSON inválido y error genérico en español). El pipeline CI se extiende con tres gates: cobertura, auditoría de dependencias (SCA) y detección de secretos.

No se agregan dependencias npm nuevas; toda la validación y el filtrado se implementan con JavaScript estándar.

---

## Architecture

El flujo de una solicitud `POST /habilitados` sigue el mismo esquema de capas que el resto de la API:

```
Cliente HTTP
    │
    ▼
Express (src/app.js)
  ├── express.json({ limit: '10kb' })  ← parsea el cuerpo; lanza SyntaxError si no es JSON válido
  ├── Ruta POST /habilitados           ← src/routes/habilitados.js
  │     ├── Validación de entrada (middleware inline)
  │     └── Lógica de negocio (filtrado de cursos)
  └── Error handler                    ← captura SyntaxError (400) y cualquier otro error (500)
       (src/app.js, al final)
```

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as app.js
    participant H as habilitados.js
    participant R as repositorio.js

    C->>A: POST /habilitados { "aprobados": [...] }
    A->>A: express.json() parsea body
    A->>H: router.post('/')
    H->>H: Validar body.aprobados
    H->>R: repositorio.listar()
    R-->>H: courses[]
    H->>H: Filtrar habilitados
    H-->>A: res.json([...])
    A-->>C: HTTP 200 [{ id, name, credits, cycle, type }, ...]
```

---

## Components and Interfaces

### `src/routes/habilitados.js` (nuevo)

Exporta un `express.Router` que registra un único handler:

```
POST /   (montado en /habilitados por app.js)
```

**Responsabilidades:**

1. Validar el cuerpo de la solicitud (ver Requisitos 3, 4 y 5).
2. Calcular los cursos habilitados (ver Requisito 1).
3. Serializar la respuesta omitiendo `prerequisites` (ver Requisito 2).

**Interfaz con `repositorio`:**

```js
const repositorio = require('../data/repositorio');
// Solo se usa:
repositorio.listar()  // → Course[]
```

La ruta nunca lee `data/cursos.json` directamente (convención de `.kiro/steering/structure.md`).

### `src/app.js` (modificado)

Se agregan tres cambios:

1. **Limitar el tamaño del cuerpo:**
   ```js
   app.use(express.json({ limit: '10kb' }));
   ```

2. **Registrar la nueva ruta:**
   ```js
   app.use('/habilitados', require('./routes/habilitados'));
   ```

3. **Mejorar el error handler** para distinguir `SyntaxError` (cuerpo JSON malformado) de otros errores:
   ```js
   app.use((err, req, res, next) => {
     if (err instanceof SyntaxError && err.status === 400) {
       return res.status(400).json({ error: 'cuerpo JSON inválido' });
     }
     console.error(err);
     res.status(500).json({ error: 'error interno del servidor' });
   });
   ```

   > **Decisión de diseño:** El mensaje de error genérico se cambia de `'internal server error'` (inglés, usado actualmente) a `'error interno del servidor'` (español) para coincidir con el Requisito 6.1 de esta funcionalidad. Los tests existentes que verifiquen el mensaje en inglés se actualizan en la misma tarea.

### `.github/workflows/ci.yml` (modificado)

El gate de cobertura se ejecuta en el job `build`; SCA y secretos se ejecutan en jobs independientes (`sca`, `secretos`), para que cada uno produzca su propio resultado aunque otro falle.

| Job | Paso | Comando | Requisito |
|-----|------|---------|-----------|
| `build` | Pruebas con cobertura | `npm test -- --coverage --coverageThreshold='{"global":{"lines":80}}'` | 7.1 |
| `sca` | Auditoría de dependencias | `npm ci` y luego `npm audit --audit-level=high` | 8.1 |
| `secretos` | Detección de secretos | checkout con `fetch-depth: 0`, instalación del binario gitleaks v8.24.3 y `./gitleaks git . --redact -v` | 9.1 |

> **Decisión de diseño — cobertura:** El umbral del 80% se configura directamente como argumento CLI al paso de CI en lugar de en `jest.config.js`, para que `npm test` local no falle si la cobertura cae momentáneamente durante el desarrollo. El threshold de CI es la barrera de integración; localmente el desarrollador decide cuándo ejecutar cobertura.

> **Decisión de diseño — gitleaks:** Se usa el binario oficial de gitleaks con el modo `git` sobre todo el historial (`fetch-depth: 0`), en lugar de la action `gitleaks/gitleaks-action`, que en un push solo revisa los commits de ese push. Un secreto borrado del código sigue en el historial y sigue siendo explotable, por lo que debe detectarse aunque se haya introducido en un commit anterior. No requiere dependencias npm nuevas.

---

## Data Models

### Request body

```json
{
  "aprobados": ["1INF25", "1INF27", "1INF49"]
}
```

| Campo | Tipo | Restricciones |
|-------|------|---------------|
| `aprobados` | `string[]` | Requerido; arreglo; longitud ≤ 87; cada elemento coincide con `^[A-Z0-9]{6}$` |

> **Nota sobre el límite de tamaño:** El límite de 87 elementos coincide con el total de cursos en `data/cursos.json`. Un arreglo mayor no tiene sentido de negocio (habría más códigos que cursos existentes) y sirve como defensa contra entradas abusivas. Para el Requisito 4.2, la validación de longitud se realiza **antes** de iterar elementos, por lo que el rechazo es O(1).

### Response body — éxito (HTTP 200)

```json
[
  {
    "id": "1INF29",
    "name": "Sistemas Operativos",
    "credits": 5.0,
    "cycle": 6,
    "type": "obligatorio"
  }
]
```

El campo `prerequisites` se omite deliberadamente (Requisito 2.2).

### Response body — error (HTTP 400 / 500)

```json
{ "error": "<mensaje>" }
```

---

## Casos no definidos por el pedido

| Caso | Decisión | Razón |
|------|----------|-------|
| Código con formato válido que no existe (p. ej. `ZZZ999`) | Se ignora; responde 200 | No es requisito de ningún curso, así que no cambia el resultado; responder 400 revelaría qué códigos existen. |
| Códigos duplicados en `aprobados` | Se ignoran (se tratan como conjunto) | Aprobar un curso dos veces no cambia qué cursos se habilitan. |
| Orden de la respuesta | Por `id` ascendente | Respuesta determinista y comparable en los tests. |
| Electivos (`cycle: null`) | Se incluyen si se cumplen sus requisitos | El pedido habla de "cursos" sin excluir electivos. |
| Tamaño del cuerpo | `express.json({ limit: '10kb' })` | 87 códigos ocupan menos de 1 KB; un cuerpo mayor se rechaza antes de parsearse. |

---

## Correctness Properties

*Una propiedad es una característica o comportamiento que debe cumplirse en todas las ejecuciones válidas del sistema; en esencia, una afirmación formal sobre lo que el sistema debe hacer. Las propiedades sirven como puente entre las especificaciones legibles por humanos y las garantías de corrección verificables por máquinas.*

### Property 1: Solo devuelve cursos con prerrequisitos satisfechos

*Para cualquier* arreglo `aprobados` válido, todo curso presente en la respuesta debe tener cada elemento de su arreglo `prerequisites` contenido en `aprobados`.

**Validates: Requirements 1.1**

---

### Property 2: Siempre incluye cursos sin prerrequisitos (a menos que ya estén aprobados)

*Para cualquier* arreglo `aprobados` válido, todo curso cuyo arreglo `prerequisites` esté vacío y cuyo `id` no esté en `aprobados` debe aparecer en la respuesta.

**Validates: Requirements 1.2, 1.5**

---

### Property 3: Excluye cursos ya aprobados

*Para cualquier* arreglo `aprobados` válido, ningún curso cuyo `id` esté en `aprobados` debe aparecer en la respuesta.

**Validates: Requirements 1.6**

---

### Property 4: Forma de los objetos Curso — campos presentes

*Para cualquier* arreglo `aprobados` válido, cada objeto Curso retornado debe contener los campos `id`, `name`, `credits`, `cycle` y `type`.

**Validates: Requirements 2.1**

---

### Property 5: Forma de los objetos Curso — prerequisites ausente

*Para cualquier* arreglo `aprobados` válido, ningún objeto Curso retornado debe contener el campo `prerequisites`.

**Validates: Requirements 2.2**

---

### Property 6: Rechazo de aprobados no-arreglo

*Para cualquier* valor JSON que no sea un arreglo (string, número, objeto, booleano, null) enviado como campo `aprobados`, la respuesta debe ser HTTP 400 con el cuerpo `{ "error": "aprobados debe ser un arreglo" }`.

**Validates: Requirements 3.1**

---

### Property 7: Rechazo de elementos no-string

*Para cualquier* arreglo `aprobados` que contenga al menos un elemento que no sea string, la respuesta debe ser HTTP 400 con el cuerpo `{ "error": "código inválido" }`.

**Validates: Requirements 3.3**

---

### Property 8: Rechazo por tamaño excesivo

*Para cualquier* arreglo `aprobados` cuya longitud sea mayor que 87, la respuesta debe ser HTTP 400 con el cuerpo `{ "error": "aprobados no puede tener más de 87 elementos" }`.

**Validates: Requirements 4.1**

---

### Property 9: Rechazo de códigos con formato inválido

*Para cualquier* arreglo de strings `aprobados` que contenga al menos un elemento que no coincida con `^[A-Z0-9]{6}$`, la respuesta debe ser HTTP 400 con el cuerpo `{ "error": "código inválido" }`, y el cuerpo de la respuesta no debe contener el valor inválido recibido.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

---

## Error Handling

### Tabla de errores

| Condición | HTTP | Cuerpo |
|-----------|------|--------|
| `aprobados` ausente o no es arreglo | 400 | `{ "error": "aprobados debe ser un arreglo" }` |
| Longitud > 87 | 400 | `{ "error": "aprobados no puede tener más de 87 elementos" }` |
| Algún elemento no es string | 400 | `{ "error": "código inválido" }` |
| Algún elemento no coincide con `^[A-Z0-9]{6}$` | 400 | `{ "error": "código inválido" }` |
| Cuerpo no es JSON válido | 400 | `{ "error": "cuerpo JSON inválido" }` |
| Error no controlado | 500 | `{ "error": "error interno del servidor" }` |

### Orden de validación

El handler aplica las validaciones en este orden, devolviendo el primer error encontrado:

1. `body.aprobados` debe existir y ser un arreglo → `"aprobados debe ser un arreglo"`
2. `body.aprobados.length` ≤ 87 → `"aprobados no puede tener más de 87 elementos"`
3. Cada elemento es string → `"código inválido"`
4. Cada elemento coincide con `^[A-Z0-9]{6}$` → `"código inválido"`

> **Decisión de diseño — validación de tamaño antes de formato:** La longitud se valida en el paso 2, antes de iterar elementos (pasos 3 y 4). Esto garantiza que una solicitud con 5 000 elementos sea rechazada en O(1) sin recorrer el arreglo, cumpliendo el límite de 200 ms del Requisito 4.2.

### Principio de no-reflexión

Los mensajes de error nunca repiten ni incluyen los valores enviados por el cliente. Esto evita reflejar entrada maliciosa (p. ej. `1INF30<script>`) y filtrar información a atacantes que sondeen el formato esperado.

### Errores de cuerpo JSON

El middleware `express.json()` lanza un `SyntaxError` con `status === 400` cuando el cuerpo no es JSON válido. El error handler de `src/app.js` intercepta este caso específico y devuelve `{ "error": "cuerpo JSON inválido" }` antes de llegar al handler genérico de 500. Sin este handler, Express respondería con su página de error por defecto, que incluye el stack trace.

---

## Testing Strategy

### Archivo de pruebas

`tests/habilitados.test.js` — pruebas con supertest sobre `src/app.js`, sin levantar el servidor.

### Pruebas de propiedad

> **Nota:** `fast-check` requeriría agregarse como `devDependency`. Dado que las instrucciones del proyecto restringen dependencias nuevas salvo que la tarea lo exija, las propiedades se implementan como pruebas de ejemplo parametrizadas en Jest (`test.each`) con conjuntos de inputs representativos que cubren el espacio de cada propiedad.

| Test | Propiedad | Requisito |
|------|-----------|-----------|
| Todos los retornados tienen prerrequisitos en aprobados | Property 1 | 1.1 |
| Cursos sin prerrequisitos (no aprobados) siempre aparecen | Property 2 | 1.2, 1.5 |
| Cursos ya aprobados no aparecen en la respuesta | Property 3 | 1.6 |
| Cada objeto tiene id, name, credits, cycle, type | Property 4 | 2.1 |
| Ningún objeto tiene prerequisites | Property 5 | 2.2 |
| No-arreglo → 400 "aprobados debe ser un arreglo" | Property 6 | 3.1 |
| Elemento no-string → 400 "código inválido" | Property 7 | 3.3 |
| Longitud > 87 → 400 tamaño | Property 8 | 4.1 |
| Código inválido (incluye `1INF30<script>`) → 400, sin reflejar valor | Property 9 | 5.1–5.5 |

### Pruebas de ejemplo (casos concretos)

| Test | Requisito |
|------|-----------|
| POST `{ aprobados: ["1INF25","1INF27","1INF49"] }` → 27 cursos | 1.3 |
| Respuesta anterior contiene 1INF29, 1INF30, 1INF31, 1INF32 | 1.4 |
| POST `{ aprobados: [] }` → solo cursos sin prerrequisitos | 1.5 |
| `aprobados` ausente → 400 | 3.2 |
| POST con 88 elementos → 400 en < 200 ms | 4.2 |
| `aprobados` con 87 elementos válidos → 200 | 4.3 |
| Error no controlado → 500, sin stack trace ni rutas | 6.1, 6.2, 6.3 |
| Cuerpo no-JSON → 400 `"cuerpo JSON inválido"` | 6.4 |
| Código inexistente con formato válido (`ZZZ999`) → 200, sin efecto en el resultado | Caso no definido |
| Códigos duplicados → mismo resultado que sin duplicar | Caso no definido |

> **Cómo se provoca el error no controlado:** con `jest.spyOn(repositorio, 'listar')` se hace que lance un error cuyo mensaje contiene una ruta de archivo (`C:\apps\malla\src\...`). El test verifica que la respuesta es 500 con `{ "error": "error interno del servidor" }` y que el cuerpo no contiene la ruta ni la palabra `at ` de un stack trace.

### Verificación de los gates

Los requisitos 7.1, 8.1 y 9.1 no se verifican con tests: los verifican los propios jobs del pipeline. La evidencia de cada uno es un run en rojo (el gate detecta el problema) y un run en verde después de corregirlo, registrados en `TRAZABILIDAD.md`.

### Cobertura

El umbral de 80% de cobertura de líneas se aplica en CI. El archivo `src/server.js` está excluido por `jest.config.js` (ya configurado).

---

## Gates del pipeline

| Gate | Herramienta y umbral | Bloquea / avisa | Etapa | Razón |
|------|----------------------|-----------------|-------|-------|
| SCA | `npm audit --audit-level=high` | Bloquea | pull request y push a main | La política de TI prohíbe dependencias con severidad alta o crítica; bloquear en el PR evita que lleguen a main. Moderadas y bajas no bloquean para no frenar el flujo por riesgos menores. |
| Secretos | gitleaks, cualquier hallazgo, todo el historial | Bloquea | pull request y push a main | La política prohíbe secretos en el repositorio; un secreto expuesto no se exceptúa, se rota. Se revisa el historial porque borrarlo del código no lo elimina. Una clave rotada puede registrarse en `.gitleaksignore` con su razón. |
| Cobertura | Jest, líneas ≥ 80 % | Bloquea | pull request y push a main | Política de TI; los requisitos de seguridad se verifican con tests, y sin una cobertura mínima podrían quedar sin verificar. |