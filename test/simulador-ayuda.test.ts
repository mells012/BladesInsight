import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { listarCatalogo } from '../src/common/isu-sov';
import { calcularPrograma } from '../src/common/simulador';
import { DURACION, explicar, nombreElemento, segundosElemento, TOLERANCIA } from '../src/common/simulador-ayuda';

describe('nombres de elementos', () => {
  it('saltos, combinaciones, giros y secuencias en palabras', () => {
    assert.equal(nombreElemento('3Lz'), 'Triple Lutz');
    assert.equal(nombreElemento('3F+Eu+3S'), 'Triple Flip + Euler + triple Salchow');
    assert.equal(nombreElemento('3T+2A+Seq'), 'Triple Toe loop + doble Axel (secuencia)');
    assert.equal(nombreElemento('FCSp4'), 'Giro volante camel, nivel 4');
    assert.equal(nombreElemento('CCoSp3V'), 'Combinación de giros con cambio de pie, nivel 3, valor reducido');
    assert.equal(nombreElemento('StSqB'), 'Secuencia de pasos, nivel básico');
    assert.equal(nombreElemento('ChSp1'), 'Giro coreográfico');
  });
  it('todo el catálogo tiene un nombre sin huecos', () => {
    for (const { codigo } of listarCatalogo()) assert.ok(!/undefined|Sp\b/.test(nombreElemento(codigo)), `${codigo}: ${nombreElemento(codigo)}`);
  });
});

describe('tiempo orientativo', () => {
  const total = (codigos: string[]) => codigos.reduce((a, c) => a + segundosElemento(c), 0);
  it('un programa completo cabe dentro de la duración', () => {
    assert.ok(total(['2A', '3Lz', '3F+3T', 'FCSp4', 'LSp4', 'CCoSp4', 'StSq4']) <= DURACION.Corto + TOLERANCIA);
    assert.ok(total(['2A', '3Lz', '3F', '3S', '3Lz+3T', '3F+2T', 'CCoSp4', 'FCSp4', 'ChSp1', 'StSq4', 'ChSq1']) <= DURACION.Libre + TOLERANCIA);
  });
  it('la respuesta del cálculo lo incluye', () =>
    assert.deepEqual(calcularPrograma('Libre', [{ codigo: 'StSq4' }]).duracion, { estimada: 35, limite: 240, tolerancia: 10 }));
});

describe('explicaciones', () => {
  it('todo aviso posible tiene explicación', () => {
    // Programas pseudoaleatorios con semilla fija: recorren muchas combinaciones de reglas incumplidas y faltantes.
    const catalogo = listarCatalogo().map((e) => e.codigo);
    const saltos = listarCatalogo().filter((e) => e.tipo === 'Salto').map((e) => e.codigo);
    let semilla = 7;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    const elegir = () => {
      if (azar(3) === 0) return { codigo: saltos[azar(saltos.length)] + (azar(2) ? '+Eu' : '') + '+' + saltos[azar(saltos.length)] };
      if (azar(8) === 0) return { codigo: `${saltos[azar(saltos.length)]}+2A+Seq` };
      return { codigo: azar(2) ? saltos[azar(saltos.length)] : catalogo[azar(catalogo.length)], segundaMitad: azar(3) === 0 };
    };
    const avisos = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const r = calcularPrograma(i % 2 ? 'Corto' : 'Libre', Array.from({ length: azar(15) }, elegir));
      for (const m of [...r.errores, ...r.faltantes]) avisos.add(m);
    }
    assert.ok(avisos.size > 30, `solo ${avisos.size} avisos distintos`);
    assert.deepEqual([...avisos].filter((m) => !explicar(m)), []);
  });
});
