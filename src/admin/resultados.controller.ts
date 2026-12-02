import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PAISES, TIPOS_PROGRAMA } from '../common/catalogos';
import { CrudController, Field } from '../common/crud.controller';
import { FormError, parseId, str, validarPuntajes } from '../common/validators';
import { Competencia, Patinadora, Resultado, Temporada } from '../entities';

const MAX_FILAS = 500;
const hoy = () => new Date().toISOString().slice(0, 10);

/** Parser CSV mínimo: separador `,` o `;` (autodetectado), campos entre comillas, comillas dobles escapadas. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const first = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"' && clean[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

function normalizarPrograma(v: string): string | null {
  const s = v.trim().toLowerCase();
  if (['corto', 'short', 'sp', 'programa corto'].includes(s)) return 'Corto';
  if (['libre', 'free', 'fs', 'programa libre'].includes(s)) return 'Libre';
  return null;
}

@Controller('admin/resultados')
export class ResultadosController extends CrudController {
  slug = 'resultados';
  title = 'Resultados históricos';
  singular = 'resultado';
  override readonly extraLinks = [{ href: '/admin/resultados/importar', label: 'Importar CSV' }];
  columns = [
    { key: 'temporada', label: 'Temporada' },
    { key: 'competencia', label: 'Competencia' },
    { key: 'patinadora', label: 'Patinadora' },
    { key: 'tipoPrograma', label: 'Segmento' },
    { key: 'tes', label: 'TES' },
    { key: 'pcs', label: 'PCS' },
    { key: 'deducciones', label: 'Ded.' },
    { key: 'total', label: 'Total' },
  ];
  constructor(
    @InjectRepository(Resultado) private repo: Repository<Resultado>,
    @InjectRepository(Competencia) private competencias: Repository<Competencia>,
    @InjectRepository(Patinadora) private patinadoras: Repository<Patinadora>,
    @InjectRepository(Temporada) private temporadas: Repository<Temporada>,
  ) { super(); }

  async rows() {
    const r = await this.repo.find({
      relations: { competencia: { temporada: true }, patinadora: true },
      order: { id: 'DESC' }, take: 500,
    });
    return r.map((x) => ({
      id: x.id, temporada: x.competencia.temporada.nombre, competencia: x.competencia.nombre,
      patinadora: `${x.patinadora.apellido}, ${x.patinadora.nombre}`, tipoPrograma: x.tipoPrograma,
      tes: x.tes.toFixed(2), pcs: x.pcs.toFixed(2), deducciones: x.deducciones.toFixed(2), total: x.total.toFixed(2),
    }));
  }
  find(id: number) {
    return this.repo.findOne({ where: { id }, relations: { competencia: true, patinadora: true } });
  }
  remove(id: number) { return this.repo.delete(id).then(() => undefined); }

  async fields(e: any, b: any): Promise<Field[]> {
    const ts = await this.temporadas.find({ order: { fechaInicio: 'DESC' } });
    return [
      { name: 'temporadaId', label: 'Temporada', type: 'select', helper: true, required: true,
        value: b?.temporadaId ?? e?.competencia?.temporadaId ?? '',
        options: ts.map((t) => ({ value: t.id, label: t.nombre })) },
      { name: 'competenciaId', label: 'Competencia', type: 'select', required: true,
        value: this.v(e, b, 'competenciaId'), dependsOn: 'temporadaId', url: '/admin/api/competencias', param: 'temporadaId' },
      { name: 'pais', label: 'País', type: 'select', helper: true, required: true,
        value: b?.pais ?? e?.patinadora?.pais ?? '',
        options: Object.entries(PAISES).map(([value, label]) => ({ value, label })) },
      { name: 'patinadoraId', label: 'Patinadora', type: 'select', required: true,
        value: this.v(e, b, 'patinadoraId'), dependsOn: 'pais', url: '/admin/api/patinadoras', param: 'pais' },
      { name: 'tipoPrograma', label: 'Segmento', type: 'select', required: true, value: this.v(e, b, 'tipoPrograma'),
        options: TIPOS_PROGRAMA.map((t) => ({ value: t, label: t })) },
      { name: 'tes', label: 'TES (puntaje técnico)', type: 'text', required: true, value: this.v(e, b, 'tes') },
      { name: 'pcs', label: 'PCS (componentes del programa)', type: 'text', required: true, value: this.v(e, b, 'pcs') },
      { name: 'deducciones', label: 'Deducciones', type: 'text', value: this.v(e, b, 'deducciones'),
        hint: 'Valor positivo; se resta. El total (TES + PCS − deducciones) lo calcula el servidor.' },
    ];
  }

  async save(id: number | null, body: any) {
    const errors: Record<string, string> = {};
    const competenciaId = parseId(body.competenciaId);
    const patinadoraId = parseId(body.patinadoraId);
    const comp = competenciaId ? await this.competencias.findOneBy({ id: competenciaId }) : null;
    const pat = patinadoraId ? await this.patinadoras.findOneBy({ id: patinadoraId }) : null;
    if (!comp) errors.competenciaId = 'Seleccione una competencia.';
    if (!pat) errors.patinadoraId = 'Seleccione una patinadora.';
    const temporadaId = parseId(body.temporadaId);
    if (comp && temporadaId && comp.temporadaId !== temporadaId) errors.competenciaId = 'La competencia no pertenece a la temporada elegida.';
    if (pat && body.pais && pat.pais !== String(body.pais)) errors.patinadoraId = 'La patinadora no pertenece al país elegido.';
    if (comp && !errors.competenciaId && comp.fechaInicio > hoy()) errors.competenciaId = 'La competencia aún no ha comenzado: no puede tener resultados.';
    const tipo = str(body.tipoPrograma);
    if (!TIPOS_PROGRAMA.includes(tipo)) errors.tipoPrograma = 'Seleccione el segmento (Corto o Libre).';

    const p = validarPuntajes(tipo, body.tes, body.pcs, body.deducciones);
    Object.assign(errors, p.errors);

    if (comp && pat && TIPOS_PROGRAMA.includes(tipo) && !errors.competenciaId && !errors.patinadoraId) {
      const dup = await this.repo.findOneBy({ competenciaId: comp.id, patinadoraId: pat.id, tipoPrograma: tipo });
      if (dup && dup.id !== id) errors.tipoPrograma = 'Ya existe un resultado de ese segmento para la patinadora en esa competencia.';
    }
    if (Object.keys(errors).length) throw new FormError(errors);
    await this.repo.save({
      id: id ?? undefined, competenciaId: comp!.id, patinadoraId: pat!.id, tipoPrograma: tipo,
      tes: p.tes!, pcs: p.pcs!, deducciones: p.deducciones!, total: p.total!,
    });
  }

  // ---------- Importación masiva (CSV pegado o cargado en el formulario) ----------
  // Rutas bajo `importar/...` para no chocar con `:id` del CRUD genérico.

  @Get('importar')
  importForm(@Req() req: any, @Res() res: any) {
    res.render('importar', { user: req.user, title: 'Importar resultados', base: this.base });
  }

  @Post('importar/procesar')
  async importar(@Req() req: any, @Res() res: any, @Body() body: any) {
    const csv = typeof body?.csv === 'string' ? body.csv : '';
    const errores: string[] = [];
    const ctx = { user: req.user, title: 'Importar resultados', base: this.base, csv };
    const fail = (list: string[]) => res.status(400).render('importar', { ...ctx, errores: list });

    const filas = parseCsv(csv);
    if (filas.length < 2) return fail(['El CSV debe tener encabezado y al menos una fila de datos.']);
    const cab = filas[0].map((h) => h.toLowerCase());
    const req_ = ['isu', 'temporada', 'competencia', 'segmento', 'tes', 'pcs'];
    const falta = req_.filter((c) => !cab.includes(c));
    if (falta.length) return fail([`Faltan columnas obligatorias: ${falta.join(', ')}. Columnas: isu, temporada, competencia, segmento, tes, pcs[, deducciones].`]);
    const datos = filas.slice(1);
    if (datos.length > MAX_FILAS) return fail([`Máximo ${MAX_FILAS} filas por importación (recibidas ${datos.length}).`]);
    const col = (r: string[], n: string) => r[cab.indexOf(n)] ?? '';

    const pats = new Map((await this.patinadoras.find()).map((p) => [p.isuId, p]));
    const comps = await this.competencias.find({ relations: { temporada: true } });
    const compKey = (t: string, n: string) => `${t.toLowerCase()}|${n.toLowerCase()}`;
    const compMap = new Map(comps.map((c) => [compKey(c.temporada.nombre, c.nombre), c]));
    const existentes = new Map((await this.repo.find()).map((r) => [`${r.competenciaId}|${r.patinadoraId}|${r.tipoPrograma}`, r]));

    const vistos = new Set<string>();
    const aGuardar: Partial<Resultado>[] = [];
    let nuevos = 0, actualizados = 0;
    datos.forEach((r, i) => {
      const n = i + 2; // número de línea en el archivo
      const err = (m: string) => errores.push(`Línea ${n}: ${m}`);
      const isu = col(r, 'isu').toUpperCase();
      const pat = pats.get(isu);
      if (!pat) return err(`patinadora con código ISU «${isu}» no registrada.`);
      const comp = compMap.get(compKey(col(r, 'temporada'), col(r, 'competencia')));
      if (!comp) return err(`competencia «${col(r, 'competencia')}» no existe en la temporada «${col(r, 'temporada')}».`);
      if (comp.fechaInicio > hoy()) return err('la competencia aún no ha comenzado.');
      const tipo = normalizarPrograma(col(r, 'segmento'));
      if (!tipo) return err(`segmento «${col(r, 'segmento')}» inválido (use Corto o Libre).`);
      const p = validarPuntajes(tipo, col(r, 'tes'), col(r, 'pcs'), col(r, 'deducciones'));
      if (Object.keys(p.errors).length) return err(Object.values(p.errors).join(' '));
      const key = `${comp.id}|${pat.id}|${tipo}`;
      if (vistos.has(key)) return err('fila duplicada dentro del archivo (misma patinadora, competencia y segmento).');
      vistos.add(key);
      const ex = existentes.get(key);
      ex ? actualizados++ : nuevos++;
      aGuardar.push({
        id: ex?.id, competenciaId: comp.id, patinadoraId: pat.id, tipoPrograma: tipo,
        tes: p.tes!, pcs: p.pcs!, deducciones: p.deducciones!, total: p.total!,
      });
    });

    // Todo o nada: si una sola fila falla no se graba ninguna.
    if (errores.length) return fail(errores.slice(0, 50).concat(errores.length > 50 ? [`… y ${errores.length - 50} errores más.`] : []));
    await this.repo.manager.transaction((m) => m.getRepository(Resultado).save(aGuardar as Resultado[]));
    res.redirect(`${this.base}?ok=${encodeURIComponent(`Importación completa: ${nuevos} nuevos, ${actualizados} actualizados.`)}`);
  }
}
