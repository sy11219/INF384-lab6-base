# Trazabilidad

## Requisito → gate → evidencia

| Requisito | Gate (herramienta y umbral) | Bloquea / avisa | Etapa | Run fallido | Run corregido |
| --- | --- | --- | --- | --- | --- |
| 3. `aprobados` no es arreglo, está ausente o tiene elementos no texto → 400 | Tests Jest en `tests/habilitados.test.js` (job `build`) | Bloquea | pull request y push a main | [CI#10](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907856052) | [CI#14](https://github.com/sy11219/INF384-lab6-base/actions/runs/45908621171)\* |
| 4. `aprobados` con más de 87 elementos → 400 en < 200 ms | Tests Jest en `tests/habilitados.test.js` (job `build`) | Bloquea | pull request y push a main | [CI#10](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907856052) | [CI#14](https://github.com/sy11219/INF384-lab6-base/actions/runs/45908621171)\* |
| 5. Código fuera de `^[A-Z0-9]{6}$` (incluye `1INF30<script>`) → 400 sin repetir el valor | Tests Jest en `tests/habilitados.test.js` (job `build`) | Bloquea | pull request y push a main | [CI#10](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907856052) | [CI#14](https://github.com/sy11219/INF384-lab6-base/actions/runs/45908621171)\* |
| 6. Error no controlado → 500 genérico sin stack ni rutas; JSON inválido → 400 | Tests Jest en `tests/habilitados.test.js` (job `build`) | Bloquea | pull request y push a main | [CI#10](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907856052) | [CI#14](https://github.com/sy11219/INF384-lab6-base/actions/runs/45908621171)\* |
| 7.1 Cobertura de líneas ≥ 80 % | Jest `--coverageThreshold` lines 80 (job `build`) | Bloquea | pull request y push a main | [CI#8](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907249050) | [CI#14](https://github.com/sy11219/INF384-lab6-base/actions/runs/45908621171)\* |
| 8.1 Sin vulnerabilidades de severidad alta o crítica | `npm audit --audit-level=high` (job `sca`) | Bloquea | pull request y push a main | [CI#8](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907249050) | [CI#9](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907591617)\* |
| 9.1 Ningún secreto en el repositorio | gitleaks `git` sobre todo el historial (job `secretos`) | Bloquea | pull request y push a main | [CI#8](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907249050) y [CI#9](https://github.com/sy11219/INF384-lab6-base/actions/runs/45907591617) | [CI#16](https://github.com/sy11219/INF384-lab6-base/actions/runs/45909397859) |

\*: El run completo figura en rojo porque el job `secretos` fallaba por el README de gitleaks copiado por error al repositorio en el commit 1646569. En ese run, el job que verifica este requisito (`build` en CI#14, `sca` en CI#9) ya está en verde. El run completo deja de fallar en [CI#16](https://github.com/sy11219/INF384-lab6-base/actions/runs/45909397859), el primero con los tres jobs en verde.

**Diagnóstico de los runs fallidos:**

- **SCA:** `lodash` 4.17.20 tenía una vulnerabilidad alta. Se corrigió subiendo la dependencia a 4.18.1.
- **Secretos (1):** `config/ejemplo.env` contenía `CATALOGO_API_KEY` desde el commit base. Se vació el valor y se registró el hallazgo en `.gitleaksignore` con su razón: la clave se considera rotada, y borrarla del archivo no la saca del historial.
- **Secretos (2):** al instalar gitleaks en local se copiaron por error al repo su ejecutable, su `LICENSE` y su `README.md`, que reemplazó al del proyecto. Ese README incluye una clave de ejemplo que gitleaks detectó (`sidekiq-secret`). Se restauró el README, se eliminaron los archivos y el hallazgo se registró como falso positivo en `.gitleaksignore`.
- **Requisitos 3 a 6:** los tests se escribieron antes que la implementación y fallaron porque la ruta no existía. Algunos de los tests que fallaron:
  - `3.2 rechaza cuerpo sin campo aprobados con 400 "aprobados debe ser un arreglo"`
  - `3.3 rechaza arreglo de 88 elementos con 400 "aprobados no puede tener más de 87 elementos" en < 200 ms`
  - `6.1-6.3 error no controlado → 500 "error interno del servidor", sin stack trace ni ruta de archivo`
  - `6.4 cuerpo no JSON → 400 "cuerpo JSON inválido", sin stack trace`
- **Cobertura:** en CI#8 el job `build` falló con 67,21 % de líneas (`src/util/formato.js` sin tests). En CI#12 seguía bajo el umbral (79,77 %). Con los tests agregados en CI#14 llegó a 100 % (70 tests en verde).

## Cambios a la propuesta de Kiro

| Documento | Qué propuso Kiro | Qué cambiaste | Por qué |
| --- | --- | --- | --- |
| requirements.md | Límite de 500 elementos en el requisito 4 | Límite de 87 | Es el total de cursos de la malla; ningún alumno puede tener más aprobados. |
| requirements.md | Formato `^[A-Z0-9]{5,10}$` y devolver el valor inválido en el mensaje de error | Exactamente 6 caracteres y error sin el valor | Todos los códigos de la malla tienen 6 caracteres; repetir el valor reflejaba la entrada del atacante (`<script>`). |
| requirements.md | No consideraba el JSON inválido como entrada no válida | Se añadió en 6.4 | Express responde por defecto con el stack trace ante JSON inválido, que es la filtración del hallazgo 2. |
| design.md | `gitleaks-action`, que en un push solo revisa los commits nuevos | `gitleaks git` con `fetch-depth: 0` (todo el historial) | La clave expuesta estaba en el commit base y la action no la habría detectado. |
| design.md | Gates como pasos del job `build`, sin decisión justificada | Jobs separados y sección con umbral, efecto, etapa y razón de cada gate | Un gate fallido no debe ocultar a los demás, y cada decisión necesita su razón. |
| tasks.md | Implementación antes que los tests, gates al final y sin corregir lo que detectan | Gates primero, tarea 6.4 de correcciones y tests de seguridad antes de la implementación | Para tener evidencia de falla y de corrección de cada requisito no funcional. |