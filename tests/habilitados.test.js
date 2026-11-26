const request = require('supertest');
const app = require('../src/app');
const repositorio = require('../src/data/repositorio');

describe('POST /habilitados — validación de entrada', () => {
  // Requisito 3.1 — aprobados debe ser un arreglo
  test.each([
    ['null',   null],
    ['string', 'INF001'],
    ['number', 42],
    ['object', {}],
    ['boolean', true],
  ])('3.1 rechaza aprobados = %s con 400 "aprobados debe ser un arreglo"', async (_label, value) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: value });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados debe ser un arreglo' });
  });

  // Requisito 3.2 — campo aprobados ausente
  test('3.2 rechaza cuerpo sin campo aprobados con 400 "aprobados debe ser un arreglo"', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados debe ser un arreglo' });
  });

  // Requisito 3.3 — arreglo con más de 87 elementos
  test('3.3 rechaza arreglo de 88 elementos con 400 "aprobados no puede tener más de 87 elementos" en < 200 ms', async () => {
    const aprobados = Array.from({ length: 88 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0');
      return `AAA${n}`;
    });

    const start = Date.now();
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });
    const elapsed = Date.now() - start;

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'aprobados no puede tener más de 87 elementos' });
    expect(elapsed).toBeLessThan(200);
  });

  // Requisito 4.1 — arreglo con exactamente 87 elementos válidos → 200
  test('4.1 acepta arreglo de exactamente 87 códigos válidos con 200', async () => {
    const aprobados = Array.from({ length: 87 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0');
      return `AAA${n}`;
    });

    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    expect(res.status).toBe(200);
  });

  // Requisito 4.2 / 5.1 — elementos no-string en el arreglo
  test.each([
    ['número', [1]],
    ['null',   [null]],
  ])('5.1 rechaza arreglo con elemento %s con 400 "código inválido"', async (_label, aprobados) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'código inválido' });
  });

  // Requisitos 5.2–5.5 — códigos con formato inválido y no-reflexión
  test.each([
    ['muy corto',          '1INF3'],
    ['muy largo',          '1INF300'],
    ['minúsculas',         '1inf30'],
    ['carácter especial',  '1INF3!'],
    ['intento XSS',        '1INF30<script>'],
  ])('5.2-5.5 rechaza código con formato inválido (%s) con 400 "código inválido" sin reflejar el valor', async (_label, codigo) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: [codigo] });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'código inválido' });
    // Propiedad de no-reflexión: el valor enviado no debe aparecer en la respuesta
    expect(JSON.stringify(res.body)).not.toContain(codigo);
  });
});

describe('4.8 errores no controlados y casos no definidos', () => {

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Requisitos 6.1, 6.2, 6.3 — error no controlado → 500 sin stack trace ni rutas
  test('6.1-6.3 error no controlado → 500 "error interno del servidor", sin stack trace ni ruta de archivo', async () => {
    const fakeError = new Error(
      'Something went wrong at C:\\apps\\malla\\src\\data\\repositorio.js:12\n    at Object.listar (C:\\apps\\malla\\src\\data\\repositorio.js:12:3)'
    );
    jest.spyOn(repositorio, 'listar').mockImplementation(() => { throw fakeError; });

    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: [] });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'error interno del servidor' });

    const bodyText = JSON.stringify(res.body);
    // No debe incluir rutas de archivo
    expect(bodyText).not.toContain('C:\\');
    expect(bodyText).not.toContain('repositorio');
    // No debe incluir fragmentos de stack trace
    expect(bodyText).not.toContain(' at ');
  });

  // Requisito 6.4 — cuerpo no JSON → 400 "cuerpo JSON inválido", sin stack trace
  test('6.4 cuerpo no JSON → 400 "cuerpo JSON inválido", sin stack trace', async () => {
    const res = await request(app)
      .post('/habilitados')
      .set('Content-Type', 'application/json')
      .send('esto no es json {{{');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'cuerpo JSON inválido' });

    const bodyText = JSON.stringify(res.body);
    expect(bodyText).not.toContain(' at ');
    expect(bodyText).not.toContain('SyntaxError');
  });

  // Caso no definido — código con formato válido pero inexistente → 200, sin efecto
  test('caso no definido: código inexistente con formato válido (ZZZ999) → 200, sin efecto en resultado', async () => {
    // Con solo un código inexistente, el resultado debe ser idéntico al de aprobados vacío
    // (todos los cursos sin prerrequisitos)
    const resConZZZ = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['ZZZ999'] });

    const resSinZZZ = await request(app)
      .post('/habilitados')
      .send({ aprobados: [] });

    expect(resConZZZ.status).toBe(200);
    expect(resSinZZZ.status).toBe(200);

    // Ambas respuestas deben ser idénticas (ZZZ999 no habilita ni deshabilita nada)
    expect(resConZZZ.body).toEqual(resSinZZZ.body);
  });

  // Caso no definido — códigos duplicados → mismo resultado que sin duplicar
  test('caso no definido: códigos duplicados en aprobados → misma respuesta que sin duplicar', async () => {
    const aprobados = ['1INF25', '1INF27', '1INF49'];
    const aprobadosDuplicados = ['1INF25', '1INF25', '1INF27', '1INF27', '1INF49', '1INF25'];

    const resSinDuplicar = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    const resDuplicados = await request(app)
      .post('/habilitados')
      .send({ aprobados: aprobadosDuplicados });

    expect(resSinDuplicar.status).toBe(200);
    expect(resDuplicados.status).toBe(200);
    expect(resDuplicados.body).toEqual(resSinDuplicar.body);
  });

  // Caso no definido — respuesta ordenada por id ascendente
  test('caso no definido: la respuesta está ordenada por id ascendente', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25', '1INF27', '1INF49'] });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);

    const ids = res.body.map((c) => c.id);
    const sorted = [...ids].sort((a, b) => a.localeCompare(b));
    expect(ids).toEqual(sorted);
  });
});

describe('4.1 Requisito 1 — cálculo de cursos habilitados (ejemplos)', () => {
  // Requisito 1.3 — exactamente 27 cursos habilitados con los tres códigos dados
  test('1.3 POST ["1INF25","1INF27","1INF49"] → 200 y exactamente 27 objetos', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25', '1INF27', '1INF49'] });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(27);
  });

  // Requisito 1.4 — la respuesta anterior incluye los cuatro ids específicos
  test('1.4 la misma respuesta contiene los ids 1INF29, 1INF30, 1INF31 y 1INF32', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: ['1INF25', '1INF27', '1INF49'] });

    expect(res.status).toBe(200);
    const ids = res.body.map((c) => c.id);
    expect(ids).toContain('1INF29');
    expect(ids).toContain('1INF30');
    expect(ids).toContain('1INF31');
    expect(ids).toContain('1INF32');
  });

  // Requisito 1.5 — aprobados vacío → solo cursos sin prerrequisitos
  test('1.5 POST [] → 200 y únicamente cursos con prerequisites vacío', async () => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados: [] });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);

    // Derivar el conjunto esperado dinámicamente desde el repositorio
    const sinPrereqs = repositorio
      .listar()
      .filter((c) => c.prerequisites.length === 0)
      .map((c) => c.id)
      .sort((a, b) => a.localeCompare(b));

    const retornados = res.body.map((c) => c.id).sort((a, b) => a.localeCompare(b));

    expect(retornados).toEqual(sinPrereqs);
  });

  // Requisito 1.6 — ningún curso aprobado aparece en la respuesta
  test.each([
    [['1INF25', '1INF27', '1INF49']],
    [['1INF25']],
    [['1INF27', '1INF49']],
  ])('1.6 ningún id de aprobados (%p) aparece en la respuesta', async (aprobados) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    expect(res.status).toBe(200);
    const idsRespuesta = res.body.map((c) => c.id);
    for (const id of aprobados) {
      expect(idsRespuesta).not.toContain(id);
    }
  });

  // Requisito 1.1 — cada curso retornado tiene todos sus prerrequisitos en aprobados
  test.each([
    [['1INF25', '1INF27', '1INF49']],
    [[]],
    [['1INF25']],
  ])('1.1 todos los cursos retornados tienen sus prerrequisitos satisfechos (aprobados=%p)', async (aprobados) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    expect(res.status).toBe(200);

    // Reconstruir un mapa id → prerequisites desde el repositorio
    const cursoPorId = new Map(
      repositorio.listar().map((c) => [c.id, c.prerequisites])
    );
    const aprobadosSet = new Set(aprobados);

    for (const curso of res.body) {
      const prereqs = cursoPorId.get(curso.id) ?? [];
      for (const prereq of prereqs) {
        expect(aprobadosSet.has(prereq)).toBe(true);
      }
    }
  });

  // Requisito 1.2 — cursos sin prerrequisitos (no aprobados) siempre aparecen
  test.each([
    [['1INF25', '1INF27', '1INF49']],
    [['1INF25']],
  ])('1.2 cursos sin prerrequisitos que no están aprobados siempre aparecen en la respuesta (aprobados=%p)', async (aprobados) => {
    const res = await request(app)
      .post('/habilitados')
      .send({ aprobados });

    expect(res.status).toBe(200);
    const idsRespuesta = new Set(res.body.map((c) => c.id));
    const aprobadosSet = new Set(aprobados);

    const sinPrereqsNoAprobados = repositorio
      .listar()
      .filter((c) => c.prerequisites.length === 0 && !aprobadosSet.has(c.id));

    for (const curso of sinPrereqsNoAprobados) {
      expect(idsRespuesta.has(curso.id)).toBe(true);
    }
  });
});

describe('Properties 4 y 5 — estructura de cada objeto retornado', () => {
  // **Validates: Requirements 2.1, 2.2**
  test.each([
    [[]],
    [['1INF25']],
    [['1INF27']],
    [['1INF49']],
    [['1INF25', '1INF27']],
    [['1INF25', '1INF27', '1INF49']],
  ])(
    'Property 4 & 5: cada objeto retornado tiene los campos correctos y no incluye prerequisites (aprobados=%j)',
    async (aprobados) => {
      const res = await request(app).post('/habilitados').send({ aprobados });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);

      for (const curso of res.body) {
        // Property 4: campos obligatorios presentes (Requisito 2.1)
        expect(curso).toHaveProperty('id');
        expect(curso).toHaveProperty('name');
        expect(curso).toHaveProperty('credits');
        expect(curso).toHaveProperty('cycle');
        expect(curso).toHaveProperty('type');

        // Property 5: prerequisites ausente (Requisito 2.2)
        expect(curso.prerequisites).toBeUndefined();
      }
    }
  );
});
