import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { csrfMiddleware, csrfToken, csrfValido } from '../src/auth/csrf';

const cookie = 'a'.repeat(64);

describe('csrf', () => {
  it('el token es determinista y depende de la cookie', () => {
    assert.equal(csrfToken(cookie), csrfToken(cookie));
    assert.notEqual(csrfToken(cookie), csrfToken('b'.repeat(64)));
  });
  it('acepta el token correcto', () => assert.ok(csrfValido(cookie, csrfToken(cookie))));
  it('rechaza ausente, vacío, de otra cookie, manipulado o de otro tipo', () => {
    const t = csrfToken(cookie);
    for (const [c, tok] of [
      [cookie, undefined], [cookie, ''], [cookie, csrfToken('b'.repeat(64))], [cookie, t.slice(0, -1) + (t.endsWith('0') ? '1' : '0')],
      [cookie, t + 'x'], [undefined, t], ['', t], [cookie, ['x']], [cookie, { a: 1 }],
    ] as const) assert.equal(csrfValido(c, tok), false, JSON.stringify([c, tok]));
  });
  it('el middleware emite cookie nueva y expone el token válido a las vistas', () => {
    const req: any = { cookies: {} }, set: any[] = [], res: any = { locals: {}, cookie: (...a: any[]) => set.push(a) };
    let next = false;
    csrfMiddleware(req, res, () => { next = true; });
    assert.ok(next);
    assert.equal(set.length, 1);
    assert.deepEqual([set[0][0], set[0][2].httpOnly, set[0][2].sameSite], ['csrf', true, 'lax']);
    assert.ok(csrfValido(set[0][1], res.locals.csrfToken));
  });
  it('el middleware reutiliza una cookie válida y reemplaza una malformada', () => {
    const ok: any = { locals: {}, cookie: () => assert.fail('no debe reemitir') };
    csrfMiddleware({ cookies: { csrf: cookie } }, ok, () => {});
    assert.equal(ok.locals.csrfToken, csrfToken(cookie));
    let reemitida = false;
    csrfMiddleware({ cookies: { csrf: 'malformada' } }, { locals: {}, cookie: () => { reemitida = true; } } as any, () => {});
    assert.ok(reemitida);
  });
});
