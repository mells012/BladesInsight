import { CanActivate, Body, Controller, ExecutionContext, Get, Injectable, OnApplicationBootstrap, Post, Req, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { LessThan, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { IntentoLogin, Sesion, Usuario } from '../entities';
import { PROD, SECRET } from './config';
import { str, validarPassword } from '../common/validators';

/** Guard global: todo /admin exige un JWT válido con rol Admin Y una sesión no revocada en base de datos. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@InjectRepository(Sesion) private sesiones: Repository<Sesion>) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    // Express enruta sin distinguir mayúsculas (/ADMIN llega al mismo controlador): se compara en minúsculas.
    const ruta = String(req.path).toLowerCase();
    if (!ruta.startsWith('/admin')) return true;
    try {
      const p: any = jwt.verify(req.cookies?.token ?? '', SECRET);
      if (p.rol !== 'Admin' || !p.jti) throw new Error('rol');
      const s = await this.sesiones.findOneBy({ id: p.jti });
      if (!s || s.expira < Date.now()) throw new Error('sesión revocada o expirada');
      req.user = { id: p.sub, nombre: p.nombre, email: p.email };
      return true;
    } catch {
      if (ruta.startsWith('/admin/api')) res.status(401).json({ error: 'No autenticado' });
      else res.redirect('/login');
      return false;
    }
  }
}

const MAX_INTENTOS = 5;
const VENTANA_MS = 15 * 60_000;
const SESION_MS = 2 * 3600_000;
// Hash falso: se compara igual cuando el correo no existe, para no revelar usuarios por tiempo de respuesta.
const HASH_FALSO = '$2a$12$QX/pgnYNAB8FVMPOm3uB0ekIvMGjP.t6LaOEctF0SneyMJFlYGN2e';

@Controller()
export class AuthController {
  constructor(
    @InjectRepository(Usuario) private usuarios: Repository<Usuario>,
    @InjectRepository(Sesion) private sesiones: Repository<Sesion>,
    @InjectRepository(IntentoLogin) private intentos: Repository<IntentoLogin>,
  ) {}

  @Get()
  home(@Res() res: any) { res.redirect('/admin'); }

  @Get('login')
  loginForm(@Res() res: any) { res.render('login', { layout: false }); }

  @Post('login')
  async login(@Req() req: any, @Res() res: any, @Body() body: any) {
    const clave = `ip:${req.ip ?? 'x'}`;
    const ahora = Date.now();
    const rec = await this.intentos.findOneBy({ clave });
    const vigente = rec && rec.hasta > ahora ? rec : null;
    if (vigente && vigente.n >= MAX_INTENTOS) {
      return res.status(429).render('login', { layout: false, error: 'Demasiados intentos. Espere 15 minutos.' });
    }
    const u = await this.usuarios.findOne({ where: { email: str(body?.email).toLowerCase() } });
    const coincide = await bcrypt.compare(str(body?.password), u?.passwordHash ?? HASH_FALSO);
    if (!u || u.rol !== 'Admin' || !coincide) {
      await this.intentos.save({ clave, n: (vigente?.n ?? 0) + 1, hasta: ahora + VENTANA_MS });
      await this.intentos.delete({ hasta: LessThan(ahora) });
      return res.status(401).render('login', { layout: false, error: 'Credenciales inválidas.' });
    }
    await this.intentos.delete({ clave });
    await this.sesiones.delete({ expira: LessThan(ahora) }); // limpieza de sesiones vencidas
    const jti = randomUUID();
    await this.sesiones.save({ id: jti, usuarioId: u.id, expira: ahora + SESION_MS });
    const token = jwt.sign({ sub: u.id, rol: u.rol, nombre: u.nombre, email: u.email }, SECRET, { expiresIn: '2h', jwtid: jti });
    res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: SESION_MS });
    res.redirect('/admin');
  }

  /** Cierra la sesión Y la revoca en el servidor: el token robado deja de servir. */
  @Post('logout')
  async logout(@Req() req: any, @Res() res: any) {
    try {
      const p: any = jwt.verify(req.cookies?.token ?? '', SECRET);
      if (p.jti) await this.sesiones.delete({ id: p.jti });
    } catch { /* token ausente o inválido: solo se limpia la cookie */ }
    res.clearCookie('token');
    res.redirect('/login');
  }
}

/** Crea el administrador inicial si no existe ninguno. */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
  constructor(@InjectRepository(Usuario) private usuarios: Repository<Usuario>) {}

  async onApplicationBootstrap() {
    if (await this.usuarios.count({ where: { rol: 'Admin' } })) return;
    const dev = process.env.NODE_ENV !== 'production';
    const email = (process.env.ADMIN_EMAIL ?? (dev ? 'admin@bladesinsight.local' : '')).toLowerCase();
    const pass = process.env.ADMIN_PASSWORD ?? (dev ? 'Admin12345!' : '');
    const err = !email || !pass ? 'faltan ADMIN_EMAIL / ADMIN_PASSWORD' : validarPassword(pass);
    if (err) { console.warn(`[seed] No se creó el administrador: ${err}`); return; }
    await this.usuarios.save({
      email, nombre: 'Administrador', rol: 'Admin', passwordHash: await bcrypt.hash(pass, 12),
    });
    console.log(`[seed] Administrador creado: ${email}`);
  }
}
