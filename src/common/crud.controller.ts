import { Body, Get, Param, ParseIntPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ListaQuery, parseLista, TAMANOS, totalPaginas, ventanaPaginas } from './paginacion';
import { FormError } from './validators';

export interface Option { value: string | number; label: string; selected?: boolean }
export interface Field {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'checkbox';
  value?: any;
  required?: boolean;
  hint?: string;
  options?: Option[];
  /** Dropdown en cascada: nombre del campo padre, URL JSON y nombre del parámetro. */
  dependsOn?: string;
  url?: string;
  param?: string;
  /** Campo auxiliar (solo filtra el dropdown siguiente, no se guarda). */
  helper?: boolean;
  error?: string;
  readonly?: boolean;
}

/** Controlador MVC genérico: lista, formulario, alta, edición y baja. Cada recurso lo extiende. */
export abstract class CrudController {
  abstract readonly slug: string;
  abstract readonly title: string;
  abstract readonly singular: string;
  abstract readonly columns: { key: string; label: string }[];
  /** Enlaces extra junto a «+ Nuevo» (p. ej. importación masiva). */
  readonly extraLinks: { href: string; label: string }[] = [];
  /** Una página de filas ya filtrada por la búsqueda (en base de datos) y el total que coincide. */
  abstract rows(lista: ListaQuery): Promise<{ rows: Record<string, any>[]; total: number }>;
  abstract find(id: number): Promise<any | null>;
  abstract fields(entity: any | null, body: any | null): Promise<Field[]>;
  abstract save(id: number | null, body: any): Promise<void>;
  abstract remove(id: number): Promise<void>;

  protected get base() { return `/admin/${this.slug}`; }
  protected v(e: any, b: any, name: string) { return b?.[name] ?? e?.[name] ?? ''; }

  @Get()
  async index(
    @Req() req: any, @Res() res: any, @Query('ok') ok?: string, @Query('err') err?: string,
    @Query('q') q?: string, @Query('page') page?: string, @Query('size') size?: string,
  ) {
    const lista = parseLista({ q, page, size });
    const { rows, total } = await this.rows(lista);
    const paginas = totalPaginas(total, lista.size);
    if (total > 0 && lista.page > paginas) return res.redirect(this.href(lista, paginas)); // página fuera de rango
    const url = (p: number) => this.href(lista, p);
    res.render('list', {
      user: req.user, title: this.title, singular: this.singular, base: this.base,
      columns: this.columns, extraLinks: this.extraLinks, ok, err,
      rows: rows.map((r) => ({ id: r.id, cells: this.columns.map((c) => r[c.key]) })),
      busqueda: lista.q, size: lista.size, tamanos: TAMANOS.map((t) => ({ value: t, selected: t === lista.size })),
      total, from: total ? lista.skip + 1 : 0, to: Math.min(lista.skip + lista.size, total),
      paginacion: paginas > 1 ? {
        prev: lista.page > 1 ? url(lista.page - 1) : null, next: lista.page < paginas ? url(lista.page + 1) : null,
        paginas: ventanaPaginas(lista.page, paginas).map((n) => (n === null ? { gap: true } : { n, href: url(n), actual: n === lista.page })),
      } : null,
    });
  }

  /** URL del listado conservando búsqueda y tamaño. */
  private href(l: ListaQuery, page: number) {
    const p = new URLSearchParams();
    if (l.q) p.set('q', l.q);
    p.set('size', String(l.size));
    if (page > 1) p.set('page', String(page));
    return `${this.base}?${p}`;
  }

  @Get('nuevo')
  async nuevo(@Req() req: any, @Res() res: any) {
    await this.renderForm(req, res, null, null, {});
  }

  @Post()
  async crear(@Req() req: any, @Res() res: any, @Body() body: any) {
    await this.submit(req, res, null, body);
  }

  @Get(':id/editar')
  async editar(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: any) {
    const e = await this.find(id);
    if (!e) return res.redirect(`${this.base}?err=${encodeURIComponent('El registro no existe.')}`);
    await this.renderForm(req, res, id, e, {});
  }

  @Post(':id/eliminar')
  async eliminar(@Param('id', ParseIntPipe) id: number, @Res() res: any) {
    try {
      await this.remove(id);
      res.redirect(`${this.base}?ok=${encodeURIComponent('Registro eliminado.')}`);
    } catch {
      res.redirect(`${this.base}?err=${encodeURIComponent('No se puede eliminar: tiene registros relacionados.')}`);
    }
  }

  @Post(':id')
  async actualizar(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Res() res: any, @Body() body: any) {
    await this.submit(req, res, id, body);
  }

  private async submit(req: any, res: any, id: number | null, body: any) {
    try {
      await this.save(id, body ?? {});
      res.redirect(`${this.base}?ok=${encodeURIComponent('Registro guardado.')}`);
    } catch (e) {
      if (!(e instanceof FormError)) throw e;
      const entity = id ? await this.find(id) : null;
      await this.renderForm(req, res, id, entity, e.errors, body ?? {});
    }
  }

  private async renderForm(req: any, res: any, id: number | null, entity: any, errors: Record<string, string>, body: any = null) {
    const fields = (await this.fields(entity, body)).map((f) => ({
      ...f,
      error: errors[f.name],
      options: f.options?.map((o) => ({ ...o, selected: String(o.value) === String(f.value) })),
    }));
    if (Object.keys(errors).length) res.status(400);
    res.render('form', {
      user: req.user, title: id ? `Editar ${this.singular}` : `Nuevo ${this.singular}`,
      action: id ? `${this.base}/${id}` : this.base, base: this.base, fields,
      summary: Object.values(errors),
    });
  }
}
