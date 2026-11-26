# Implementation Plan: Endpoint POST /habilitados

## Overview

Implementar el endpoint `POST /habilitados` que, dado un arreglo de códigos de cursos aprobados, devuelve los cursos que el estudiante puede matricular a continuación. La implementación modifica `src/app.js`, crea `src/routes/habilitados.js` y `tests/habilitados.test.js`, actualiza el pipeline en `.github/workflows/ci.yml`, corrige los hallazgos de SCA y secretos del repositorio base, y registra la trazabilidad en `TRAZABILIDAD.md`.

**Orden de ejecución:** las tareas no se ejecutan en orden numérico, sino según el grafo de dependencias del final. Primero se agregan los gates (tarea 6) y se corrigen los hallazgos que detectan, para dejar un run fallido y uno corregido como evidencia. Luego se escriben los tests de seguridad (4.6 y 4.8) antes de implementar la ruta, para que fallen primero y quede evidencia de que detectan cada hallazgo.

## Tasks

- [ ] 1. Actualizar `src/app.js`: límite de cuerpo, nueva ruta y error handler mejorado
  - Cambiar `app.use(express.json())` por `app.use(express.json({ limit: '10kb' }))` para rechazar cuerpos mayores a 10 KB antes de parsear.
  - Registrar la nueva ruta: `app.use('/habilitados', require('./routes/habilitados'))` antes del error handler.
  - Reemplazar el error handler existente por uno que distinga `SyntaxError` con `status === 400` (cuerpo JSON inválido → 400 `"cuerpo JSON inválido"`) de cualquier otro error (→ 500 `"error interno del servidor"`). El mensaje genérico cambia de `'internal server error'` a `'error interno del servidor'`.
  - Actualizar `tests/errores.test.js`: cambiar la aserción que espera `'internal server error'` para esperar `'error interno del servidor'`.
  - _Requisitos: 6.1, 6.2, 6.3, 6.4_

- [ ] 2. Crear `src/routes/habilitados.js` con validación y lógica de negocio
  - [ ] 2.1 Implementar la validación de entrada en el handler `POST /`
    - Validar en orden: (1) `body.aprobados` existe y es arreglo → 400 `"aprobados debe ser un arreglo"`; (2) `body.aprobados.length <= 87` → 400 `"aprobados no puede tener más de 87 elementos"`; (3) cada elemento es `string` → 400 `"código inválido"`; (4) cada elemento coincide con `/^[A-Z0-9]{6}$/` → 400 `"código inválido"`. Los mensajes de error nunca repiten ni incluyen el valor recibido.
    - _Requisitos: 3.1, 3.2, 3.3, 4.1, 4.2, 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ] 2.2 Implementar el cálculo de cursos habilitados y la serialización de respuesta
    - Construir un `Set` a partir de `aprobados` (los duplicados se ignoran). Llamar a `repositorio.listar()` (nunca leer `cursos.json` directamente). Filtrar los cursos que cumplen: todos sus `prerequisites` están en el `Set` **y** su `id` no está en el `Set`. Ordenar por `id` ascendente. Mapear cada curso habilitado a `{ id, name, credits, cycle, type }`, omitiendo `prerequisites`. Devolver el arreglo con `res.json(...)`.
    - _Requisitos: 1.1, 1.2, 1.5, 1.6, 2.1, 2.2_

- [ ] 3. Checkpoint — Verificar comportamiento básico de la ruta
  - Ejecutar `npm test` y confirmar que todos los tests existentes y los de seguridad (4.6 y 4.8) pasan con la nueva implementación. Consultar al usuario si surgen dudas.

- [ ] 4. Crear `tests/habilitados.test.js` con pruebas de propiedad y casos concretos
  - [ ] 4.1 Escribir tests de ejemplo para los criterios del Requisito 1
    - `POST { "aprobados": ["1INF25","1INF27","1INF49"] }` → 200, exactamente 27 objetos.
    - La respuesta anterior contiene los ids `1INF29`, `1INF30`, `1INF31` y `1INF32`.
    - `POST { "aprobados": [] }` → 200, solo cursos cuyo arreglo `prerequisites` está vacío.
    - Ningún curso cuyo `id` esté en `aprobados` aparece en la respuesta.
    - _Requisitos: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [ ] 4.2 Escribir tests de estructura de respuesta (Properties 4 y 5)
    - Usar `test.each` con distintos arreglos `aprobados` válidos. Para cada objeto retornado verificar que contiene `id`, `name`, `credits`, `cycle` y `type`, y que `prerequisites` es `undefined`.
    - _Requisitos: 2.1, 2.2_

  - [ ]* 4.3 Escribir test de propiedad para prerrequisitos satisfechos (Property 1)
    - **Property 1: Solo devuelve cursos con prerrequisitos satisfechos**
    - Usar `test.each` con varios arreglos `aprobados` válidos. Para cada curso retornado afirmar que todos sus `prerequisites` están contenidos en `aprobados`.
    - **Validates: Requisito 1.1**

  - [ ]* 4.4 Escribir test de propiedad para cursos sin prerrequisitos (Property 2)
    - **Property 2: Siempre incluye cursos sin prerrequisitos (a menos que ya estén aprobados)**
    - Usar `test.each` con varios arreglos `aprobados` válidos. Para cada curso de `repositorio.listar()` con `prerequisites` vacío y cuyo `id` no esté en `aprobados`, afirmar que aparece en la respuesta.
    - **Validates: Requisitos 1.2, 1.5**

  - [ ]* 4.5 Escribir test de propiedad para exclusión de aprobados (Property 3)
    - **Property 3: Excluye cursos ya aprobados**
    - Usar `test.each` con varios arreglos `aprobados` válidos. Para cada `id` del arreglo `aprobados`, afirmar que no aparece en la respuesta.
    - **Validates: Requisito 1.6**

  - [ ] 4.6 Escribir tests para validaciones de entrada (Requisitos 3, 4 y 5) — **se ejecuta antes de las tareas 1 y 2; los tests deben fallar**
    - Usar `test.each` para: valores no arreglo (`null`, `string`, `number`, `object`, `boolean`) → 400 `"aprobados debe ser un arreglo"`; `aprobados` ausente → 400 `"aprobados debe ser un arreglo"`; arreglo con 88 elementos → 400 `"aprobados no puede tener más de 87 elementos"` (verificar también que responde en < 200 ms); arreglo con exactamente 87 elementos válidos → 200; elementos no string (p. ej. `[1]`, `[null]`) → 400 `"código inválido"`; códigos con < 6 chars, > 6 chars, minúsculas, caracteres no alfanuméricos y el valor `"1INF30<script>"` → 400 `"código inválido"` y el cuerpo no contiene el valor enviado.
    - _Requisitos: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 4.7 Escribir test de propiedad para no-reflexión (Property 9)
    - **Property 9: Rechazo de códigos con formato inválido sin reflejar el valor recibido**
    - Usar `test.each` con distintos strings con formato inválido. Afirmar que la respuesta es 400 `"código inválido"` y que `JSON.stringify(res.body)` no contiene el valor enviado.
    - **Validates: Requisitos 5.1, 5.2, 5.3, 5.4, 5.5**

  - [ ] 4.8 Escribir tests para errores no controlados y casos no definidos — **se ejecuta antes de las tareas 1 y 2; los tests de error deben fallar**
    - Error no controlado: usar `jest.spyOn(repositorio, 'listar')` para lanzar un error cuyo mensaje contiene una ruta de archivo y la palabra `at `. Verificar respuesta 500 `{ "error": "error interno del servidor" }`, sin stack trace ni rutas.
    - Cuerpo no JSON en `POST /habilitados` → 400 `{ "error": "cuerpo JSON inválido" }`, sin stack trace.
    - Código con formato válido inexistente (`ZZZ999`) → 200 sin efecto en el resultado.
    - Códigos duplicados en `aprobados` → misma respuesta que sin duplicar.
    - La respuesta está ordenada por `id` ascendente.
    - _Requisitos: 6.1, 6.2, 6.3, 6.4; casos no definidos de design.md_

- [ ] 5. Checkpoint — Ejecutar toda la suite y revisar cobertura
  - Ejecutar `npm test -- --coverage --coverageThreshold='{"global":{"lines":80}}'` y confirmar que todos los tests nuevos y existentes pasan y que la cobertura de líneas es ≥ 80 %. Si no lo es, agregar tests para los módulos con menor cobertura (p. ej. `src/util/formato.js`). Consultar al usuario si surgen dudas.
  - _Requisito: 7.1_

- [ ] 6. Actualizar `.github/workflows/ci.yml` con los tres gates de CI — **se ejecuta primero**
  - [ ] 6.1 Agregar el gate de cobertura al job `build`
    - Reemplazar el paso `Ejecutar pruebas` por `npm test -- --coverage --coverageThreshold='{"global":{"lines":80}}'`. El umbral vive en CI, no en `jest.config.js`, para que `npm test` local no falle si la cobertura cae momentáneamente.
    - _Requisito: 7.1_

  - [ ] 6.2 Agregar el job `sca` para auditoría de dependencias
    - Crear un job independiente `sca` que ejecute `npm ci` seguido de `npm audit --audit-level=high`. Falla si hay vulnerabilidades de gravedad alta o crítica.
    - _Requisito: 8.1_

  - [ ] 6.3 Agregar el job `secretos` para detección de secretos con gitleaks
    - Crear un job independiente `secretos` con `actions/checkout@v4` y `fetch-depth: 0` (historial completo), descarga del binario oficial gitleaks v8.24.3 para Linux, y ejecución de `./gitleaks git . --redact -v`. Falla si se detecta algún secreto en cualquier commit del historial.
    - _Requisito: 9.1_

  - [ ] 6.4 Corregir los hallazgos que detectan los gates
    - SCA: ejecutar `npm install lodash@4.18.1` para eliminar la vulnerabilidad alta de `lodash` 4.17.20, y verificar con `npm audit --audit-level=high`.
    - Secretos: dejar vacío `CATALOGO_API_KEY` en `config/ejemplo.env` y crear `.gitleaksignore` con un comentario de la razón (clave de ejemplo expuesta en el commit base, rotada) y el fingerprint que reporta el job `secretos`.
    - Se ejecuta después de registrar el link del run fallido de 6.1–6.3.
    - _Requisitos: 8.1, 9.1_

- [ ] 7. Actualizar `TRAZABILIDAD.md`
  - Completar la tabla `Requisito → gate → evidencia` para los requisitos no funcionales (3 a 9): indicar el test o gate, la herramienta y el umbral, si bloquea, la etapa del pipeline, y dejar las columnas `Run fallido` y `Run corregido` listas para que el equipo registre la evidencia de cada gate al ejecutar el pipeline.
  - _Requisitos: 3–9_

- [ ] 8. Checkpoint final — Confirmar integridad de la implementación
  - Ejecutar `npm test` y verificar que la suite completa pasa sin errores. Consultar al usuario si surgen dudas.

## Notes

- Las tareas marcadas con `*` son opcionales y pueden omitirse para una entrega MVP más rápida; lo que verifican ya está cubierto por 4.1, 4.6 y 4.8.
- Cada tarea referencia los criterios de aceptación específicos para trazabilidad.
- Los checkpoints garantizan validación incremental antes de continuar.
- Las pruebas de propiedad usan `test.each` con inputs representativos (sin `fast-check`, que requeriría una nueva `devDependency`).
- Las pruebas unitarias validan casos concretos y condiciones de borde.
- El campo `prerequisites` se omite intencionalmente de la respuesta (Requisito 2.2).
- El orden de validación (tipo → tamaño → tipo de elemento → formato) garantiza rechazo O(1) ante arreglos grandes (Requisito 4.2).
- Los tests de seguridad (4.6 y 4.8) se escriben antes de la implementación para que fallen primero: ese run es la evidencia de falla de los requisitos 3 a 6 en `TRAZABILIDAD.md`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["6.1", "6.2", "6.3"] },
    { "id": 1, "tasks": ["6.4"] },
    { "id": 2, "tasks": ["4.6", "4.8"] },
    { "id": 3, "tasks": ["1"] },
    { "id": 4, "tasks": ["2.1"] },
    { "id": 5, "tasks": ["2.2"] },
    { "id": 6, "tasks": ["3"] },
    { "id": 7, "tasks": ["4.1", "4.2"] },
    { "id": 8, "tasks": ["4.3", "4.4", "4.5", "4.7"] },
    { "id": 9, "tasks": ["5"] },
    { "id": 10, "tasks": ["7"] },
    { "id": 11, "tasks": ["8"] }
  ]
}
```