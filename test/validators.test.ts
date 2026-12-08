import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  edadEn, LIMITES, parseDate, parseDecimal, parseId, str, validarPassword, validarPuntajes,
} from '../src/common/validators';

describe('str', () => {
  it('recorta strings y descarta lo que no es string', () => {
    assert.equal(str('  hola '), 'hola');
    assert.equal(str(42), '');
    assert.equal(str(undefined), '');
    assert.equal(str(['a']), '');
  });
});

describe('parseDate', () => {
  it('acepta fechas reales', () => assert.ok(parseDate('2024-02-29')));
  it('rechaza formato inválido', () => {
    assert.equal(parseDate('29/02/2024'), null);
    assert.equal(parseDate('2024-2-9'), null);
  });
  it('rechaza fechas inexistentes (no las "corrige")', () => {
    assert.equal(parseDate('2023-02-29'), null);
    assert.equal(parseDate('2024-13-01'), null);
    assert.equal(parseDate('2024-04-31'), null);
  });
});

describe('parseId', () => {
  it('acepta enteros positivos', () => assert.equal(parseId('12'), 12));
  it('rechaza 0, negativos, decimales, texto e inyecciones', () => {
    for (const v of ['0', '-1', '1.5', 'abc', '1; DROP TABLE', '', undefined, 1234567890]) {
      assert.equal(parseId(v), null, String(v));
    }
  });
});

describe('edadEn', () => {
  const nac = new Date('2010-07-01T00:00:00Z');
  it('cumple años justo el día de referencia', () => assert.equal(edadEn(nac, new Date('2025-07-01T00:00:00Z')), 15));
  it('un día antes aún tiene 14', () => assert.equal(edadEn(nac, new Date('2025-06-30T00:00:00Z')), 14));
  it('maneja año bisiesto', () => {
    const b = new Date('2008-02-29T00:00:00Z');
    assert.equal(edadEn(b, new Date('2024-02-28T00:00:00Z')), 15);
    assert.equal(edadEn(b, new Date('2024-02-29T00:00:00Z')), 16);
  });
});

describe('validarPassword', () => {
  it('acepta una contraseña fuerte', () => assert.equal(validarPassword('Admin12345!'), null));
  it('rechaza corta', () => assert.match(validarPassword('Ab1')!, /10 caracteres/));
  it('exige mayúscula, minúscula y número', () => {
    assert.ok(validarPassword('soloMinusculas'));
    assert.ok(validarPassword('SOLOMAYUSCULAS1'));
    assert.ok(validarPassword('SinNumerosAqui'));
  });
});

describe('parseDecimal', () => {
  it('acepta punto y coma decimal', () => {
    assert.equal(parseDecimal('41.20'), 41.2);
    assert.equal(parseDecimal('41,2'), 41.2);
    assert.equal(parseDecimal('7'), 7);
  });
  it('rechaza más de 2 decimales, negativos, notación científica y texto', () => {
    for (const v of ['1.234', '-1', '1e3', 'abc', '', '12345', undefined]) assert.equal(parseDecimal(v), null, String(v));
  });
});

describe('validarPuntajes', () => {
  it('calcula el total en el servidor (TES + PCS − deducciones)', () => {
    const r = validarPuntajes('Corto', '41.20', '35.10', '1');
    assert.deepEqual(r.errors, {});
    assert.equal(r.total, 75.3);
  });
  it('evita errores de punto flotante', () => assert.equal(validarPuntajes('Libre', '0.1', '0.2', '').total, 0.3));
  it('deducciones vacías = 0', () => assert.equal(validarPuntajes('Libre', '80', '70', '').deducciones, 0));
  it('TES y PCS en el límite exacto son válidos', () => {
    assert.deepEqual(validarPuntajes('Corto', String(LIMITES.Corto.tes), String(LIMITES.Corto.pcs), '0').errors, {});
  });
  it('el tope de PCS sale de 3 componentes × 10 × factor ISU 2786 (corto 39.90, libre 80.10)', () => {
    assert.equal(LIMITES.Corto.pcs, 39.9);
    assert.equal(LIMITES.Libre.pcs, 80.1);
    assert.deepEqual(validarPuntajes('Corto', '40', '39.90', '').errors, {});
    assert.deepEqual(validarPuntajes('Libre', '90', '80.10', '').errors, {});
  });
  it('PCS por encima del tope teórico se rechaza (p. ej. 39.91 en corto, 80.11 en libre)', () => {
    assert.match(validarPuntajes('Corto', '40', '39.91', '').errors.pcs, /no puede superar 39.9/);
    assert.match(validarPuntajes('Libre', '90', '80.11', '').errors.pcs, /no puede superar 80.1/);
    assert.ok(validarPuntajes('Corto', '40', '50', '').errors.pcs);   // el límite anterior (50) ya no vale
  });
  it('rechaza TES/PCS sobre el máximo del segmento', () => {
    assert.ok(validarPuntajes('Corto', '81', '30', '').errors.tes);
    assert.ok(validarPuntajes('Corto', '40', '51', '').errors.pcs);
    // un valor válido en libre no lo es en corto
    assert.deepEqual(validarPuntajes('Libre', '100', '60', '').errors, {});
  });
  it('rechaza PCS = 0, deducciones excesivas y entradas no numéricas', () => {
    assert.ok(validarPuntajes('Libre', '50', '0', '').errors.pcs);
    assert.ok(validarPuntajes('Libre', '50', '50', '21').errors.deducciones);
    const r = validarPuntajes('Libre', 'x', 'y', 'z');
    assert.ok(r.errors.tes && r.errors.pcs && r.errors.deducciones);
  });
});
