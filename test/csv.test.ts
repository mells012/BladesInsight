import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { normalizarPrograma, parseCsv } from '../src/common/csv';

describe('parseCsv', () => {
  it('parsea con coma y recorta espacios', () => {
    assert.deepEqual(parseCsv('a, b ,c\n1,2,3'), [['a', 'b', 'c'], ['1', '2', '3']]);
  });
  it('autodetecta punto y coma', () => assert.deepEqual(parseCsv('a;b\n1,5;2'), [['a', 'b'], ['1,5', '2']]));
  it('respeta comillas, separadores y comillas dobles escapadas', () => {
    assert.deepEqual(parseCsv('n,m\n"Copa, Final","dijo ""hola"""'), [['n', 'm'], ['Copa, Final', 'dijo "hola"']]);
  });
  it('acepta saltos de línea de Windows, BOM y líneas vacías', () => {
    assert.deepEqual(parseCsv('﻿a,b\r\n\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
  });
  it('conserva celdas vacías', () => assert.deepEqual(parseCsv('a,b,c\n1,,3'), [['a', 'b', 'c'], ['1', '', '3']]));
  it('texto vacío = sin filas', () => assert.deepEqual(parseCsv(''), []));
});

describe('normalizarPrograma', () => {
  it('reconoce alias', () => {
    for (const v of ['Corto', 'short', 'SP', ' programa corto ']) assert.equal(normalizarPrograma(v), 'Corto');
    for (const v of ['LIBRE', 'Free', 'fs']) assert.equal(normalizarPrograma(v), 'Libre');
  });
  it('rechaza lo desconocido', () => assert.equal(normalizarPrograma('exhibición'), null));
});
