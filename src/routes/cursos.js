const express = require('express');
const repositorio = require('../data/repositorio');

const router = express.Router();

function mapearCurso(curso) {
  return {
    id: curso.id,
    name: curso.name,
    credits: curso.credits,
    cycle: curso.cycle,
    type: curso.type,
  };
}

router.get('/', (req, res) => {
  const { ciclo } = req.query;

  if (ciclo !== undefined) {
    const numero = Number(ciclo);
    if (!Number.isInteger(numero) || numero < 5 || numero > 10) {
      return res.status(400).json({ error: 'ciclo debe ser un entero entre 5 y 10' });
    }
    return res.json(repositorio.listarPorCiclo(numero).map(mapearCurso));
  }

  res.json(repositorio.listar().map(mapearCurso));
});

router.get('/:codigo', (req, res) => {
  const curso = repositorio.obtener(req.params.codigo);

  if (!curso) {
    return res.status(404).json({ error: 'curso no encontrado' });
  }

  const prerequisites = (curso.prerequisites || []).map((id) => {
    const prereq = repositorio.obtener(id);
    return { id, name: prereq ? prereq.name : null };
  });

  res.json({
    id: curso.id,
    name: curso.name,
    credits: curso.credits,
    cycle: curso.cycle,
    type: curso.type,
    prerequisites,
  });
});

module.exports = router;
