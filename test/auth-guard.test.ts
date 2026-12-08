import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { AdminGuard } from '../src/auth/auth';

/** Ejecuta el guard sin cookie y dice si dejó pasar la petición. */
async function pasaSinSesion(path: string) {
  const res = { status: () => ({ json: () => undefined }), redirect: () => undefined };
  const ctx: any = { switchToHttp: () => ({ getRequest: () => ({ path, cookies: {} }), getResponse: () => res }) };
  return new AdminGuard({} as any).canActivate(ctx);
}

describe('AdminGuard', () => {
  it('protege /admin sin importar mayúsculas', async () => {
    for (const p of ['/admin', '/Admin/temporadas', '/ADMIN/api/catalogo', '/aDmIn/resultados'])
      assert.equal(await pasaSinSesion(p), false, p);
  });
  it('deja públicas las rutas fuera de /admin', async () => {
    for (const p of ['/login', '/simulador', '/simulador/calcular']) assert.equal(await pasaSinSesion(p), true, p);
  });
});
