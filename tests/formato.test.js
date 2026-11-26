'use strict';

const {
  formatearNombre,
  formatearCreditos,
  formatearCiclo,
  formatearTipo,
  resumenCurso,
  totalCreditos,
  agruparPorCiclo,
  ordenarPorCreditos,
  listaRequisitos,
} = require('../src/util/formato');

describe('formatearNombre', () => {
  test('capitaliza la primera letra de cada palabra', () => {
    expect(formatearNombre('SISTEMAS OPERATIVOS')).toBe('Sistemas Operativos');
  });

  test('maneja una sola palabra', () => {
    expect(formatearNombre('algebra')).toBe('Algebra');
  });

  test('nombre ya bien capitalizado queda igual', () => {
    expect(formatearNombre('Calculo')).toBe('Calculo');
  });
});

describe('formatearCreditos', () => {
  test('formatea un número entero con un decimal', () => {
    expect(formatearCreditos(5)).toBe('5.0 créditos');
  });

  test('formatea un número decimal', () => {
    expect(formatearCreditos(3.5)).toBe('3.5 créditos');
  });
});

describe('formatearCiclo', () => {
  test('devuelve "Electivo" cuando el ciclo es null', () => {
    expect(formatearCiclo(null)).toBe('Electivo');
  });

  test('devuelve "Electivo" cuando el ciclo es undefined', () => {
    expect(formatearCiclo(undefined)).toBe('Electivo');
  });

  test('devuelve la etiqueta de ciclo para un número', () => {
    expect(formatearCiclo(3)).toBe('Ciclo 3');
  });
});

describe('formatearTipo', () => {
  test('devuelve "Obligatorio" para tipo obligatorio', () => {
    expect(formatearTipo('obligatorio')).toBe('Obligatorio');
  });

  test('devuelve "Electivo" para cualquier otro tipo', () => {
    expect(formatearTipo('electivo')).toBe('Electivo');
    expect(formatearTipo('otro')).toBe('Electivo');
  });
});

describe('resumenCurso', () => {
  test('combina id, nombre y créditos', () => {
    const curso = { id: '1INF25', name: 'Intro', credits: 4 };
    expect(resumenCurso(curso)).toBe('1INF25 · Intro · 4.0 créditos');
  });
});

describe('totalCreditos', () => {
  test('suma los créditos de todos los cursos', () => {
    const cursos = [{ credits: 3 }, { credits: 4 }, { credits: 5 }];
    expect(totalCreditos(cursos)).toBe(12);
  });

  test('devuelve 0 para un arreglo vacío', () => {
    expect(totalCreditos([])).toBe(0);
  });
});

describe('agruparPorCiclo', () => {
  test('agrupa cursos por ciclo y ordena por id dentro de cada grupo', () => {
    const cursos = [
      { id: '1INF30', credits: 5, cycle: 1 },
      { id: '1INF25', credits: 5, cycle: 1 },
      { id: '1INF99', credits: 3, cycle: null },
    ];
    const grupos = agruparPorCiclo(cursos);
    expect(grupos['Ciclo 1'].map((c) => c.id)).toEqual(['1INF25', '1INF30']);
    expect(grupos['Electivo'].map((c) => c.id)).toEqual(['1INF99']);
  });
});

describe('ordenarPorCreditos', () => {
  test('ordena por créditos descendente y luego por id ascendente', () => {
    const cursos = [
      { id: '1INF30', credits: 3 },
      { id: '1INF25', credits: 5 },
      { id: '1INF28', credits: 5 },
    ];
    const result = ordenarPorCreditos(cursos).map((c) => c.id);
    expect(result).toEqual(['1INF25', '1INF28', '1INF30']);
  });
});

describe('listaRequisitos', () => {
  test('devuelve "Sin requisitos" para arreglo vacío', () => {
    expect(listaRequisitos([])).toBe('Sin requisitos');
  });

  test('devuelve los códigos ordenados y separados por coma', () => {
    expect(listaRequisitos(['1INF30', '1INF25'])).toBe('1INF25, 1INF30');
  });

  test('devuelve un único código sin coma', () => {
    expect(listaRequisitos(['1INF25'])).toBe('1INF25');
  });
});
