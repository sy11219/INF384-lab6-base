const request = require('supertest');
const express = require('express');

// Build a minimal Express app that uses the same error middleware as app.js,
// plus a test route that intentionally throws an unhandled error.
// This avoids polluting the production app with test-only routes.

const path = require('path');
const repositorio = require('../src/data/repositorio');

function buildTestApp() {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', cursos: repositorio.listar().length });
  });

  app.use('/cursos', require('../src/routes/cursos'));

  // Synthetic route that always throws — only present in this test harness
  app.get('/test-error', (req, res, next) => {
    next(new Error('forced error'));
  });

  // Same error-handling middleware as in src/app.js
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400) {
      return res.status(400).json({ error: 'cuerpo JSON inválido' });
    }
    console.error(err);
    res.status(500).json({ error: 'error interno del servidor' });
  });

  return app;
}

describe('Middleware de errores (Requisito 3.1)', () => {
  test('3.1 devuelve 500 con mensaje genérico ante un error no controlado', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/test-error');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'error interno del servidor' });
  });
});
