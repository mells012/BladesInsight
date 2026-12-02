import { InitialSchema1760000000000 } from './1760000000000-InitialSchema';
import { RecalcularValoresBaseSOV21760000100000 } from './1760000100000-RecalcularValoresBaseSOV2786';

/** Lista explícita (funciona igual con ts-node y con dist/). Agregue las nuevas migraciones al final. */
export const MIGRATIONS = [InitialSchema1760000000000, RecalcularValoresBaseSOV21760000100000];
