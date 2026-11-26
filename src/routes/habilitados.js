const express = require('express');
const repositorio = require('../data/repositorio');

const router = express.Router();

const CODIGO_RE = /^[A-Z0-9]{6}$/;
const MAX_APROBADOS = 87;

router.post('/', (req, res) => {
  const { body } = req;

  // 1. body.aprobados debe existir y ser un arreglo
  if (!Array.isArray(body.aprobados)) {
    return res.status(400).json({ error: 'aprobados debe ser un arreglo' });
  }

  // 2. Tamaño máximo — O(1), antes de iterar elementos
  if (body.aprobados.length > MAX_APROBADOS) {
    return res.status(400).json({ error: 'aprobados no puede tener más de 87 elementos' });
  }

  // 3. Cada elemento debe ser string
  for (const elemento of body.aprobados) {
    if (typeof elemento !== 'string') {
      return res.status(400).json({ error: 'código inválido' });
    }
  }

  // 4. Cada elemento debe coincidir con ^[A-Z0-9]{6}$
  for (const elemento of body.aprobados) {
    if (!CODIGO_RE.test(elemento)) {
      return res.status(400).json({ error: 'código inválido' });
    }
  }

  // Lógica de negocio (tarea 2.2)
  const aprobadosSet = new Set(body.aprobados);

  const habilitados = repositorio
    .listar()
    .filter(
      (curso) =>
        !aprobadosSet.has(curso.id) &&
        curso.prerequisites.every((prereq) => aprobadosSet.has(prereq))
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ id, name, credits, cycle, type }) => ({ id, name, credits, cycle, type }));

  res.json(habilitados);
});

module.exports = router;
