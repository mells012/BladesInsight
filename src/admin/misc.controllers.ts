import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { FACTORES_PCS, FUENTE_SOV, listarCatalogo, resolverElemento } from '../common/isu-sov';
import { estimar, resumir, valorBasePrograma } from '../common/estimacion';
import { analizarPrograma } from '../common/reglas-programa';
import { parseId, str } from '../common/validators';
import {
  Competencia, ElementoPlaneado, Inscripcion, Patinadora, ProgramaPlaneado, Resultado, Temporada,
} from '../entities';

@Controller('admin')
export class DashboardController {
  constructor(
    @InjectRepository(Temporada) private t: Repository<Temporada>,
    @InjectRepository(Competencia) private c: Repository<Competencia>,
    @InjectRepository(Patinadora) private p: Repository<Patinadora>,
    @InjectRepository(Inscripcion) private i: Repository<Inscripcion>,
    @InjectRepository(ProgramaPlaneado) private pp: Repository<ProgramaPlaneado>,
    @InjectRepository(ElementoPlaneado) private e: Repository<ElementoPlaneado>,
    @InjectRepository(Resultado) private r: Repository<Resultado>,
  ) {}

  @Get()
  async index(@Req() req: any, @Res() res: any) {
    const [temporadas, competencias, patinadoras, inscripciones, programas, elementos, resultados] = await Promise.all(
      [this.t, this.c, this.p, this.i, this.pp, this.e, this.r].map((r: Repository<any>) => r.count()),
    );
    res.render('dashboard', {
      user: req.user, title: 'Panel',
      destacadas: [
        { label: 'Patinadoras', n: patinadoras, href: '/admin/patinadoras', img: 'patinadoras' },
        { label: 'Competencias', n: competencias, href: '/admin/competencias', img: 'competencias' },
        { label: 'Programas planeados', n: programas, href: '/admin/programas-planeados', img: 'programas' },
        { label: 'Resultados históricos', n: resultados, href: '/admin/resultados', img: 'resultados' },
      ],
      stats: [
        { label: 'Temporadas', n: temporadas, href: '/admin/temporadas' },
        { label: 'Inscripciones', n: inscripciones, href: '/admin/inscripciones' },
        { label: 'Elementos planeados', n: elementos, href: '/admin/elementos-planeados' },
      ],
    });
  }
}

/** Endpoints JSON que alimentan los dropdowns en cascada (protegidos por el guard global). */
@Controller('admin/api')
export class ApiController {
  constructor(
    @InjectRepository(Competencia) private c: Repository<Competencia>,
    @InjectRepository(Patinadora) private p: Repository<Patinadora>,
    @InjectRepository(ProgramaPlaneado) private pp: Repository<ProgramaPlaneado>,
    @InjectRepository(Resultado) private res: Repository<Resultado>,
    @InjectRepository(ElementoPlaneado) private el: Repository<ElementoPlaneado>,
    @InjectRepository(Inscripcion) private ins: Repository<Inscripcion>,
  ) {}

  /**
   * Historial de una patinadora para el motor de estimación.
   * Parámetros: `patinadoraId` o `isu` (uno obligatorio); opcionales `tipoPrograma` (Corto|Libre), `temporadaId`, `limite` (1-200, def. 50).
   * Devuelve resumen por segmento + resultados (más recientes primero).
   */
  @Get('resultados')
  async resultados(
    @Res({ passthrough: true }) r: any,
    @Query('patinadoraId') patinadoraId?: string, @Query('isu') isu?: string,
    @Query('tipoPrograma') tipoPrograma?: string, @Query('temporadaId') temporadaId?: string,
    @Query('limite') limite?: string,
  ) {
    const bad = (error: string) => { r.status(400); return { error }; };
    const id = parseId(patinadoraId);
    const isuId = str(isu).toUpperCase();
    if (!id && !/^ISU-\d{6}$/.test(isuId)) return bad('Indique patinadoraId o isu (formato ISU-123456).');
    if (tipoPrograma && !['Corto', 'Libre'].includes(tipoPrograma)) return bad('tipoPrograma debe ser Corto o Libre.');
    if (temporadaId && !parseId(temporadaId)) return bad('temporadaId inválido.');
    const lim = limite === undefined ? 50 : parseId(limite);
    if (!lim || lim > 200) return bad('limite debe estar entre 1 y 200.');

    const pat = await this.p.findOne({ where: id ? { id } : { isuId } });
    if (!pat) { r.status(404); return { error: 'Patinadora no encontrada.' }; }
    const rows = await this.res.find({
      where: {
        patinadoraId: pat.id,
        ...(tipoPrograma ? { tipoPrograma } : {}),
        ...(temporadaId ? { competencia: { temporadaId: Number(temporadaId) } } : {}),
      },
      relations: { competencia: { temporada: true } },
      order: { competencia: { fechaInicio: 'DESC' }, id: 'DESC' },
    });
    const segs = ['Corto', 'Libre'].filter((t) => !tipoPrograma || t === tipoPrograma);
    return {
      patinadora: { id: pat.id, isuId: pat.isuId, nombre: `${pat.nombre} ${pat.apellido}`, pais: pat.pais },
      resumen: Object.fromEntries(segs.map((t) => [t, resumir(rows.filter((x) => x.tipoPrograma === t))])),
      resultados: rows.slice(0, lim).map((x) => ({
        id: x.id, temporada: x.competencia.temporada.nombre, competencia: x.competencia.nombre,
        tipoCompetencia: x.competencia.tipo, fecha: x.competencia.fechaInicio, tipoPrograma: x.tipoPrograma,
        tes: x.tes, pcs: x.pcs, deducciones: x.deducciones, total: x.total,
      })),
    };
  }

  /** Programa planeado con sus elementos y el valor base total (TES esperado sin GOE). */
  @Get('programas-planeados/:id')
  async programa(@Param('id') idRaw: string, @Res({ passthrough: true }) r: any) {
    const id = parseId(idRaw);
    const prog = id ? await this.pp.findOne({ where: { id }, relations: { patinadora: true, temporada: true } }) : null;
    if (!prog) { r.status(404); return { error: 'Programa planeado no encontrado.' }; }
    const els = await this.el.find({ where: { programaPlaneadoId: prog.id }, order: { orden: 'ASC' } });
    return {
      id: prog.id, tipoPrograma: prog.tipoPrograma, temporada: prog.temporada.nombre,
      patinadora: { id: prog.patinadora.id, isuId: prog.patinadora.isuId },
      elementos: els.map((e) => ({ orden: e.orden, codigo: e.codigo, tipo: e.tipo, valorBase: e.valorBase, segundaMitad: e.segundaMitad })),
      valorBaseTotal: valorBasePrograma(els, prog.tipoPrograma),
      // Cumplimiento de la estructura del programa (Mujeres Senior 2026/27): errores = reglas incumplidas; faltantes = lo que aún falta.
      validacion: analizarPrograma(prog.tipoPrograma, els),
    };
  }

  /**
   * Estimación del segmento de un programa planeado (línea base estadística; ver `estimar`).
   * `programaPlaneadoId` obligatorio. Con `competenciaId` solo opera sobre inscritas y usa únicamente
   * resultados ANTERIORES a esa competencia (sin mirar al futuro).
   * `brecha.planVsHistorico` = valor base del plan − TES histórico estimado: >0 el plan es más exigente
   * de lo que la patinadora puntúa hoy en técnica; <0 hay margen.
   */
  @Get('estimacion')
  async estimacion(
    @Res({ passthrough: true }) r: any,
    @Query('programaPlaneadoId') programaId?: string, @Query('competenciaId') competenciaId?: string,
  ) {
    const fail = (code: number, error: string) => { r.status(code); return { error }; };
    const pid = parseId(programaId);
    if (!pid) return fail(400, 'programaPlaneadoId es obligatorio.');
    if (competenciaId && !parseId(competenciaId)) return fail(400, 'competenciaId inválido.');
    const prog = await this.pp.findOne({ where: { id: pid }, relations: { patinadora: true, temporada: true } });
    if (!prog) return fail(404, 'Programa planeado no encontrado.');

    let antesDe: string | undefined;
    let comp: Competencia | null = null;
    if (competenciaId) {
      comp = await this.c.findOneBy({ id: Number(competenciaId) });
      if (!comp) return fail(404, 'Competencia no encontrada.');
      if (!(await this.ins.findOneBy({ competenciaId: comp.id, patinadoraId: prog.patinadoraId }))) {
        return fail(422, 'La patinadora no está inscrita en esa competencia: el estimador solo opera sobre inscritas.');
      }
      antesDe = comp.fechaInicio;
    }
    const hist = await this.res.find({
      where: {
        patinadoraId: prog.patinadoraId, tipoPrograma: prog.tipoPrograma,
        ...(antesDe ? { competencia: { fechaInicio: LessThan(antesDe) } } : {}),
      },
      relations: { competencia: true },
      order: { competencia: { fechaInicio: 'DESC' }, id: 'DESC' },
    });
    const est = estimar(hist);
    if (!est) return fail(422, 'Sin resultados históricos de este segmento: no hay base para estimar.');
    const planEls = await this.el.find({ where: { programaPlaneadoId: prog.id } });
    const base = valorBasePrograma(planEls, prog.tipoPrograma);
    const completo = analizarPrograma(prog.tipoPrograma, planEls).completo;
    return {
      programaPlaneadoId: prog.id, tipoPrograma: prog.tipoPrograma,
      patinadora: { id: prog.patinadora.id, isuId: prog.patinadora.isuId },
      competenciaId: comp?.id ?? null,
      estimacion: est,
      plan: { valorBaseTotal: base, completo },
      brecha: { planVsHistorico: Math.round((base - est.tes) * 100) / 100 },
      metodo: 'Promedio con decaimiento exponencial (0.8) sobre resultados del mismo segmento; rango = total ± desviación ponderada.',
    };
  }

  @Get('competencias')
  async competencias(@Query('temporadaId') temporadaId?: string) {
    const id = parseId(temporadaId);
    if (!id) return [];
    const rows = await this.c.find({ where: { temporadaId: id }, order: { fechaInicio: 'ASC' } });
    return rows.map((r) => ({ value: r.id, label: `${r.nombre} (${r.tipo})` }));
  }

  @Get('patinadoras')
  async patinadoras(@Query('pais') pais?: string) {
    if (!/^[A-Z]{3}$/.test(pais ?? '')) return [];
    const rows = await this.p.find({ where: { pais }, order: { apellido: 'ASC' } });
    return rows.map((r) => ({ value: r.id, label: `${r.apellido}, ${r.nombre}` }));
  }

  @Get('programas-planeados')
  async programas(@Query('patinadoraId') patinadoraId?: string) {
    const id = parseId(patinadoraId);
    if (!id) return [];
    const rows = await this.pp.find({ where: { patinadoraId: id }, relations: { temporada: true } });
    return rows.map((r) => ({ value: r.id, label: `${r.temporada.nombre} · ${r.tipoPrograma}` }));
  }

  /** Catálogo completo de valores base vigente y su fuente, para que el core use exactamente la misma tabla. */
  @Get('catalogo')
  catalogo() {
    return { fuente: FUENTE_SOV, factoresPcs: FACTORES_PCS, elementos: listarCatalogo() };
  }

  @Get('valor-base')
  valorBase(@Query('codigo') codigo?: string) {
    const r = resolverElemento((codigo ?? '').trim());
    return r ? { valido: true, ...r } : { valido: false };
  }
}
