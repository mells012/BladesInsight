import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { listarCatalogo, resolverElemento, valorGoe } from '../src/common/isu-sov';
import { FILAS_SOV } from './goe-sov.fixture';

const filas = FILAS_SOV.trim().split('\n').map((l) => {
  const [codigo, ...n] = l.split(' ');
  return { codigo, n: n.map(Number) };
});
const GOES = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];

describe('GOE · tabla oficial (ISU 2786)', () => {
  it('la transcripción cubre todo el catálogo', () =>
    assert.deepEqual(filas.map((f) => f.codigo).sort(), listarCatalogo().map((e) => e.codigo).sort()));

  it('valor base y los diez GOE coinciden fila por fila', () => {
    for (const { codigo, n } of filas) {
      assert.equal(Math.round(resolverElemento(codigo)!.base * 100), n[5], `base ${codigo}`);
      const esperado = [...n.slice(0, 5), ...n.slice(6)];
      assert.deepEqual(GOES.map((g) => Math.round(valorGoe(codigo, g) * 100)), esperado, codigo);
    }
  });
});

describe('GOE · combinaciones y secuencias', () => {
  it('se calcula sobre el salto más difícil, no sobre la suma', () => {
    assert.equal(valorGoe('3Lz+3T', 5), 2.95);
    assert.equal(valorGoe('3T+3Lz', -2), -1.18);
    assert.equal(valorGoe('3F+Eu+3S', 1), 0.53);
    assert.equal(valorGoe('3T+2A+Seq', 3), 1.26);
  });
  it('GOE 0 no suma nada', () => assert.equal(valorGoe('3Lz', 0), 0));
});
