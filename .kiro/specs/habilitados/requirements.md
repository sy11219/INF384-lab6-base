# Requirements Document

## Introduction

El servicio Malla INF actualmente permite a los estudiantes listar e inspeccionar cursos individuales. Esta funcionalidad agrega `POST /habilitados`, que indica a un estudiante qué cursos puede matricular a continuación. Dado el listado de códigos de cursos que el estudiante ya ha aprobado, el endpoint retorna todos los cursos cuyos prerrequisitos están completamente satisfechos por dicho listado. Un curso sin prerrequisitos siempre está habilitado. El endpoint valida su entrada de forma estricta y se defiende contra ataques de denegación de servicio y filtración de información identificados en una revisión del prototipo.

## Glossary

- **API**: El servicio HTTP Express 4 definido en `src/app.js`.
- **Curso**: Un objeto de curso proveniente de `data/cursos.json` con los campos `id`, `name`, `credits`, `cycle`, `type` y `prerequisites`.
- **Habilitados_Route**: El router Express definido en `src/routes/habilitados.js` que maneja `POST /habilitados`.
- **Repositorio**: La capa de datos en memoria exportada por `src/data/repositorio.js` (`listar()`, `listarPorCiclo()`, `obtener()`).
- **Codigo**: Una cadena identificadora de curso. Formato válido: exactamente 6 caracteres alfanuméricos en mayúsculas que coincidan con `^[A-Z0-9]{6}$`.
- **aprobados**: El arreglo JSON de valores Codigo proporcionado por el cliente en el cuerpo de la solicitud, que representa los cursos que el estudiante ya ha aprobado.
- **habilitado**: Un curso está habilitado cuando cada elemento de su arreglo `prerequisites` está presente en `aprobados`, o cuando su arreglo `prerequisites` está vacío.
- **CI_Pipeline**: El flujo de trabajo de GitHub Actions definido en `.github/workflows/ci.yml`.

---

## Requirements

### Requisito 1: Calcular los cursos habilitados

**Historia de usuario:** Como estudiante, quiero enviar la lista de cursos que he aprobado y recibir los cursos en los que puedo matricularme a continuación, para poder planificar mi próximo semestre.

#### Criterios de Aceptación

1. WHEN se recibe una solicitud `POST /habilitados` con un arreglo `aprobados` válido, THE Habilitados_Route SHALL retornar HTTP 200 y un arreglo JSON de objetos Curso cuyos prerrequisitos estén todos contenidos en `aprobados`.
2. WHEN se recibe una solicitud `POST /habilitados` con un arreglo `aprobados` válido, THE Habilitados_Route SHALL incluir en la respuesta todo Curso cuyo arreglo `prerequisites` esté vacío.
3. WHEN se recibe una solicitud `POST /habilitados` con `{ "aprobados": ["1INF25", "1INF27", "1INF49"] }`, THE Habilitados_Route SHALL retornar un arreglo JSON que contenga exactamente 27 objetos Curso.
4. WHEN se recibe una solicitud `POST /habilitados` con `{ "aprobados": ["1INF25", "1INF27", "1INF49"] }`, THE Habilitados_Route SHALL incluir en la respuesta los objetos Curso con ids `1INF29`, `1INF30`, `1INF31` y `1INF32`.
5. WHEN se recibe una solicitud `POST /habilitados` con `{ "aprobados": [] }`, THE Habilitados_Route SHALL retornar un arreglo JSON que contenga únicamente los objetos Curso cuyo arreglo `prerequisites` esté vacío.
6. WHEN se recibe una solicitud `POST /habilitados` con un arreglo `aprobados` válido, THE Habilitados_Route SHALL NOT incluir en la respuesta ningún Curso cuyo `id` ya esté presente en `aprobados`.

### Requisito 2: Estructura de la respuesta

**Historia de usuario:** Como aplicación cliente, quiero que cada curso habilitado en la respuesta incluya sus campos clave, para poder mostrar la información sin realizar más solicitudes.

#### Criterios de Aceptación

1. WHEN THE Habilitados_Route retorna un objeto Curso, THE Habilitados_Route SHALL incluir los campos `id`, `name`, `credits`, `cycle` y `type` en ese objeto.
2. WHEN THE Habilitados_Route retorna un objeto Curso, THE Habilitados_Route SHALL NOT incluir el campo `prerequisites` en ese objeto.

### Requisito 3: Validación de entrada — tipo de arreglo

**Historia de usuario:** Como desarrollador que integra la API, quiero que el endpoint rechace valores no arreglo para `aprobados`, para recibir un error claro cuando envíe una solicitud mal formada.

#### Criterios de Aceptación

1. WHEN el campo `aprobados` en el cuerpo de la solicitud no es un arreglo, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "aprobados debe ser un arreglo" }`.
2. WHEN el campo `aprobados` está ausente del cuerpo de la solicitud, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "aprobados debe ser un arreglo" }`.
3. IF algún elemento de aprobados no es una cadena de texto, THE Habilitados_Route SHALL responder HTTP 400 con { "error": "código inválido" }.

### Requisito 4: Validación de entrada — tamaño del arreglo

**Historia de usuario:** Como operador, quiero que el endpoint rechace entradas excesivamente grandes, para que una sola solicitud no pueda agotar los recursos del servidor.

#### Criterios de Aceptación

1. IF el arreglo aprobados tiene más de 87 elementos, THE Habilitados_Route SHALL responder HTTP 400 con { "error": "aprobados no puede tener más de 87 elementos" }.
2. WHEN el cuerpo de la solicitud contiene un arreglo `aprobados` con más de 500 elementos, THE Habilitados_Route SHALL retornar la respuesta HTTP 400 en un plazo de 200 ms.
3. WHEN el arreglo aprobados tiene exactamente 87 elementos con formato válido, THE Habilitados_Route SHALL responder HTTP 200.

### Requisito 5: Validación de entrada — formato de código

**Historia de usuario:** Como operador, quiero que el endpoint rechace códigos de curso mal formados, para que los intentos de inyección y los datos basura no lleguen a la lógica de negocio.

#### Criterios de Aceptación

1. IF un elemento de aprobados no coincide con ^[A-Z0-9]{6}$, THE Habilitados_Route SHALL responder HTTP 400 con { "error": "código inválido" }, sin incluir el valor recibido.
2. WHEN un elemento de `aprobados` contiene menos de 6 caracteres, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "código inválido" }`.
3. WHEN un elemento de `aprobados` contiene más de 6 caracteres, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "código inválido" }`.
4. WHEN un elemento de `aprobados` contiene una letra minúscula, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "código inválido" }`.
5. WHEN un elemento de `aprobados` contiene un carácter que no es alfanumérico, THE Habilitados_Route SHALL responder con HTTP 400 y el cuerpo `{ "error": "código inválido" }`.

### Requisito 6: Manejo de errores no controlados

**Historia de usuario:** Como operador, quiero que los errores no controlados retornen un mensaje genérico, para que los detalles internos del servidor nunca queden expuestos a los clientes.

#### Criterios de Aceptación

1. IF ocurre un error no controlado durante el procesamiento de la solicitud, THE Habilitados_Route SHALL responder con HTTP 500 y el cuerpo `{ "error": "error interno del servidor" }`.
2. IF ocurre un error no controlado durante el procesamiento de la solicitud, THE Habilitados_Route SHALL NOT incluir un stack trace en el cuerpo de la respuesta.
3. IF ocurre un error no controlado durante el procesamiento de la solicitud, THE Habilitados_Route SHALL NOT incluir una ruta de archivo en el cuerpo de la respuesta.
4. IF el cuerpo de la solicitud no es JSON válido, THE API SHALL responder HTTP 400 con { "error": "cuerpo JSON inválido" } sin stack trace ni rutas de archivo.

### Requisito 7: Pipeline CI — umbral de cobertura

**Historia de usuario:** Como miembro del equipo, quiero que el pipeline CI exija una cobertura mínima de pruebas, para que el código sin pruebas no pueda ser fusionado.

#### Criterios de Aceptación

1. IF la cobertura de líneas en el proyecto está por debajo del 80%, THE CI_Pipeline SHALL fallar la compilación.

### Requisito 8: Pipeline CI — control de vulnerabilidades en dependencias

**Historia de usuario:** Como miembro del equipo, quiero que el pipeline CI bloquee compilaciones con vulnerabilidades conocidas de alta gravedad, para que las dependencias inseguras no sean desplegadas.

#### Criterios de Aceptación

1. IF `npm audit` reporta una vulnerabilidad de gravedad alta o crítica, THE CI_Pipeline SHALL fallar la compilación.

### Requisito 9: Pipeline CI — control de detección de secretos

**Historia de usuario:** Como miembro del equipo, quiero que el pipeline CI detecte secretos confirmados, para que las credenciales nunca sean publicadas en el repositorio.

#### Criterios de Aceptación

1. IF gitleaks detecta un secreto en el repositorio, THE CI_Pipeline SHALL fallar la compilación.