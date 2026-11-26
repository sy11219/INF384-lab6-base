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
