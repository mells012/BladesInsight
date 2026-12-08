export const PROD = process.env.NODE_ENV === 'production';
export const SECRET = process.env.JWT_SECRET ?? 'dev-secret-no-usar-en-produccion';
if (PROD && !process.env.JWT_SECRET) throw new Error('JWT_SECRET es obligatorio en producción');
