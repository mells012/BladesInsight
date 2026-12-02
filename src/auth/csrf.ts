import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { PROD, SECRET } from './config';

/**
 * CSRF por doble envío con HMAC: cada visitante recibe una cookie aleatoria `csrf` (httpOnly) y los formularios
 * llevan `_csrf = HMAC(SECRET, cookie)`. Un atacante no puede leer la cookie ni calcular el HMAC.
 * Sirve igual antes y después del login (protege también el propio login).
 */
export const csrfToken = (cookie: string) => createHmac('sha256', SECRET).update(`csrf:${cookie}`).digest('hex');

export function csrfValido(cookie: unknown, token: unknown): boolean {
  if (typeof cookie !== 'string' || !cookie || typeof token !== 'string') return false;
  const a = Buffer.from(csrfToken(cookie));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Middleware: asegura la cookie y expone `csrfToken` a las vistas (res.locals). */
export function csrfMiddleware(req: any, res: any, next: () => void) {
  let c = req.cookies?.csrf;
  if (typeof c !== 'string' || !/^[a-f0-9]{64}$/.test(c)) {
    c = randomBytes(32).toString('hex');
    req.cookies = { ...req.cookies, csrf: c };
    res.cookie('csrf', c, { httpOnly: true, sameSite: 'lax', secure: PROD });
  }
  res.locals.csrfToken = csrfToken(c);
  next();
}

/** Guard global: toda petición que modifica estado debe traer un `_csrf` válido. */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
    if (csrfValido(req.cookies?.csrf, req.body?._csrf)) return true;
    throw new ForbiddenException('Token CSRF inválido o ausente. Recargue la página e intente de nuevo.');
  }
}
