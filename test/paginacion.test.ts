import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { escaparLike, parseLista, totalPaginas, ventanaPaginas } from '../src/common/paginacion';

describe('parseLista', () => {
  it('valores por defecto', () => assert.deepEqual(parseLista({}), { q: '', page: 1, size: 25, skip: 0 }));
  it('calcula skip', () => assert.equal(parseLista({ page: '3', size: '10' }).skip, 20));
  it('tamaño fuera de la lista vuelve al defecto', () => {
    for (const s of ['7', '1000000', '-5', 'abc', '0', undefined]) assert.equal(parseLista({ size: s }).size, 25, String(s));
  });
  it('página inválida o absurda se corrige', () => {
    for (const p of ['0', '-1', 'x', '1.5', '', undefined, ['1']]) assert.equal(parseLista({ page: p }).page, 1, String(p));
    assert.equal(parseLista({ page: '999999999' }).page, 100_000);
  });
  it('recorta la búsqueda y descarta lo que no es texto', () => {
    assert.equal(parseLista({ q: '  ana  ' }).q, 'ana');
    assert.equal(parseLista({ q: 'x'.repeat(500) }).q.length, 100);
    assert.equal(parseLista({ q: ['a', 'b'] }).q, '');
  });
});

describe('escaparLike', () => {
  it('escapa %, _ y \\', () => assert.equal(escaparLike('50%_a\\b'), '50\\%\\_a\\\\b'));
  it('deja el resto igual', () => assert.equal(escaparLike("o'neil"), "o'neil"));
});

describe('totalPaginas / ventanaPaginas', () => {
  it('totalPaginas', () => {
    assert.equal(totalPaginas(0, 25), 1);
    assert.equal(totalPaginas(25, 25), 1);
    assert.equal(totalPaginas(26, 25), 2);
  });
  it('pocas páginas: todas', () => assert.deepEqual(ventanaPaginas(2, 4), [1, 2, 3, 4]));
  it('muchas páginas: primera, última, ±2 y huecos', () => {
    assert.deepEqual(ventanaPaginas(10, 20), [1, null, 8, 9, 10, 11, 12, null, 20]);
    assert.deepEqual(ventanaPaginas(1, 20), [1, 2, 3, null, 20]);
    assert.deepEqual(ventanaPaginas(20, 20), [1, null, 18, 19, 20]);
  });
  it('sin hueco cuando son contiguas', () => assert.deepEqual(ventanaPaginas(4, 8), [1, 2, 3, 4, 5, 6, null, 8]));
});
