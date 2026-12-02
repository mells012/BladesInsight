export const PAISES: Record<string, string> = {
  USA: 'Estados Unidos', JPN: 'Japón', KOR: 'Corea del Sur', RUS: 'Rusia (ISU)', BEL: 'Bélgica',
  CAN: 'Canadá', FRA: 'Francia', ITA: 'Italia', GER: 'Alemania', GBR: 'Reino Unido',
  GEO: 'Georgia', ESP: 'España', SUI: 'Suiza', FIN: 'Finlandia', SWE: 'Suecia', NED: 'Países Bajos',
  AUT: 'Austria', CZE: 'Chequia', POL: 'Polonia', HUN: 'Hungría', LAT: 'Letonia', EST: 'Estonia',
  AUS: 'Australia', CHN: 'China', ISR: 'Israel', ARM: 'Armenia', UKR: 'Ucrania', AZE: 'Azerbaiyán',
  MEX: 'México', ECU: 'Ecuador', BRA: 'Brasil', ARG: 'Argentina', COL: 'Colombia',
};

export const TIPOS_COMPETENCIA = [
  'GrandPrix', 'FinalGrandPrix', 'Mundial', 'CuatroContinentes', 'Europeo', 'JuegosOlimpicos', 'Challenger',
];
export const TIPOS_PROGRAMA = ['Corto', 'Libre'];

// Los valores base ISU viven en ./isu-sov (fuente: ISU Communication 2786). Se reexporta por compatibilidad.
export { resolverElemento } from './isu-sov';
