const request = require('supertest');
const app = require('../src/app');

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
  const repositorio = require('../src/data/repositorio');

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
