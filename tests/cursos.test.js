const request = require('supertest');
const app = require('../src/app');

describe('GET /cursos', () => {
  // Criterio 1.1 — devuelve todos los cursos sin prerequisites
  test('1.1 devuelve 200 con los 87 cursos, sin el campo prerequisites', async () => {
    const res = await request(app).get('/cursos');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(87);

    for (const curso of res.body) {
      expect(typeof curso.id).toBe('string');
      expect(typeof curso.name).toBe('string');
      expect(typeof curso.credits).toBe('number');
      // cycle can be a number (obligatorio) or null (electives without assigned cycle)
      expect(curso.cycle === null || typeof curso.cycle === 'number').toBe(true);
      expect(typeof curso.type).toBe('string');
      expect(curso.prerequisites).toBeUndefined();
    }
  });

  // Criterio 1.2 — filtro por ciclo válido
  test('1.2 GET /cursos?ciclo=6 devuelve 200 con solo los cursos del ciclo 6', async () => {
    const res = await request(app).get('/cursos?ciclo=6');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body.every((c) => c.cycle === 6)).toBe(true);
    expect(res.body.every((c) => c.prerequisites === undefined)).toBe(true);
  });

  // Criterio 1.3a — ciclo fuera de rango
  test('1.3a GET /cursos?ciclo=4 devuelve 400 con mensaje de error', async () => {
    const res = await request(app).get('/cursos?ciclo=4');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'ciclo debe ser un entero entre 5 y 10' });
  });

  // Criterio 1.3b — ciclo no numérico
  test('1.3b GET /cursos?ciclo=abc devuelve 400 con mensaje de error', async () => {
    const res = await request(app).get('/cursos?ciclo=abc');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'ciclo debe ser un entero entre 5 y 10' });
  });
});

describe('GET /cursos/:codigo', () => {
  // Criterio 2.1 — código existente devuelve curso con prerequisitos resueltos
  test('2.1 devuelve 200 con el curso y sus prerequisitos con id y name', async () => {
    // 1INF29 (Sistemas Operativos) requires 1INF25 (Programación 2)
    const res = await request(app).get('/cursos/1INF29');

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('1INF29');
    expect(res.body.name).toBe('Sistemas Operativos');
    expect(typeof res.body.credits).toBe('number');
    expect(typeof res.body.cycle).toBe('number');
    expect(typeof res.body.type).toBe('string');
    expect(Array.isArray(res.body.prerequisites)).toBe(true);
    expect(res.body.prerequisites).toHaveLength(1);
    expect(res.body.prerequisites[0]).toEqual({ id: '1INF25', name: 'Programación 2' });
  });

  // Criterio 2.1 — curso sin prerequisitos devuelve arreglo vacío
  test('2.1 devuelve arreglo vacío de prerequisitos cuando el curso no tiene ninguno', async () => {
    // 1GES92 (Taller de Habilidades Interpersonales) has no prerequisites
    const res = await request(app).get('/cursos/1GES92');

    expect(res.status).toBe(200);
    expect(res.body.id).toBe('1GES92');
    expect(Array.isArray(res.body.prerequisites)).toBe(true);
    expect(res.body.prerequisites).toHaveLength(0);
  });

  // Criterio 2.2 — código inexistente devuelve 404
  test('2.2 devuelve 404 con mensaje de error para un código inexistente', async () => {
    const res = await request(app).get('/cursos/NOEXISTE');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'curso no encontrado' });
  });
});
