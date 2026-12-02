export class FormError extends Error {
  constructor(public errors: Record<string, string>) {
    super('Datos inválidos');
  }
}

export function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export function parseDate(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

export function parseId(v: unknown): number | null {
  const s = str(v);
  return /^\d{1,9}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

/** Edad cumplida en una fecha de referencia. */
export function edadEn(nacimiento: Date, ref: Date): number {
  let e = ref.getUTCFullYear() - nacimiento.getUTCFullYear();
  const m = ref.getUTCMonth() - nacimiento.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < nacimiento.getUTCDate())) e--;
  return e;
}

export function validarPassword(p: string): string | null {
  if (p.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (!/[a-z]/.test(p) || !/[A-Z]/.test(p) || !/\d/.test(p)) {
    return 'La contraseña debe incluir mayúsculas, minúsculas y números.';
  }
  return null;
}

/** Número decimal con punto o coma (hasta 2 decimales). null si no es válido. */
export function parseDecimal(v: unknown): number | null {
  const s = str(v).replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

export const redondear2 = (n: number) => Math.round(n * 100) / 100;

/** Valida y calcula un resultado de segmento. Devuelve errores por campo o los valores ya calculados. */
export const LIMITES = {
  Corto: { tes: 80, pcs: 50 },
  Libre: { tes: 140, pcs: 100 },
} as const;
export const MAX_DEDUCCIONES = 20;

export function validarPuntajes(tipo: string, tesRaw: unknown, pcsRaw: unknown, dedRaw: unknown) {
  const errors: Record<string, string> = {};
  const lim = LIMITES[tipo as keyof typeof LIMITES];
  const tes = parseDecimal(tesRaw);
  const pcs = parseDecimal(pcsRaw);
  const ded = str(dedRaw) === '' ? 0 : parseDecimal(dedRaw);
  if (tes === null) errors.tes = 'TES inválido (número con hasta 2 decimales).';
  else if (lim && tes > lim.tes) errors.tes = `El TES de un programa ${tipo.toLowerCase()} no puede superar ${lim.tes}.`;
  if (pcs === null) errors.pcs = 'PCS inválido (número con hasta 2 decimales).';
  else if (pcs <= 0) errors.pcs = 'El PCS debe ser mayor que 0.';
  else if (lim && pcs > lim.pcs) errors.pcs = `El PCS de un programa ${tipo.toLowerCase()} no puede superar ${lim.pcs}.`;
  if (ded === null) errors.deducciones = 'Deducciones inválidas (número positivo; se resta del total).';
  else if (ded > MAX_DEDUCCIONES) errors.deducciones = `Las deducciones no pueden superar ${MAX_DEDUCCIONES}.`;
  if (Object.keys(errors).length) return { errors };
  return { errors, tes: tes!, pcs: pcs!, deducciones: ded!, total: redondear2(tes! + pcs! - ded!) };
}
