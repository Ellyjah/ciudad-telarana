/**
 * Ciudad Telaraña: claves internas del contrato (CONTRATOS 4-5 y glosario de REGLAS).
 * Solo claves, sin números del manual (esos van en config.mjs). Sin Foundry: se importa desde node --test.
 */

/** Atributos (REGLAS 1.1, p. 66). */
export const ATRIBUTOS = ["fisico", "destreza", "inteligencia", "percepcion"];

/** Habilidades (REGLAS 1.2, pp. 69-71): atributo habitual y si admite especialidades (asterisco). */
export const HABILIDADES = {
  advertir: { atributo: "percepcion", especialidades: false },
  armasDistancia: { atributo: "destreza", especialidades: true },
  artes: { atributo: "percepcion", especialidades: true },
  atletismo: { atributo: "fisico", especialidades: true },
  callejeo: { atributo: "percepcion", especialidades: false },
  cienciaTorcida: { atributo: "inteligencia", especialidades: true },
  comercio: { atributo: "inteligencia", especialidades: false },
  conducir: { atributo: "destreza", especialidades: true },
  conviccion: { atributo: "inteligencia", especialidades: false },
  cuerpoACuerpo: { atributo: "fisico", especialidades: true },
  documentacion: { atributo: "percepcion", especialidades: false },
  electromecanica: { atributo: "destreza", especialidades: true },
  humanidades: { atributo: "inteligencia", especialidades: true },
  informatica: { atributo: "inteligencia", especialidades: false },
  leyes: { atributo: "inteligencia", especialidades: false },
  naturaleza: { atributo: "inteligencia", especialidades: true },
  noticias: { atributo: "percepcion", especialidades: false },
  salud: { atributo: "inteligencia", especialidades: true },
  sigilo: { atributo: "destreza", especialidades: false }
};

/** Virtudes (REGLAS 1.4, p. 72). */
export const VIRTUDES = ["vagabundo", "valiente", "valioso", "veloz", "ventajista", "versatil", "vidente", "vital", "virtuoso", "voluntarioso"];

/** Categorías de PNJ (REGLAS 1.9) y tipos de rival de los conflictos (REGLAS 1.7). */
export const CATEGORIAS_PNJ = ["humano", "sectario", "emisario", "esperpento", "bestia", "centinela", "principe", "monarca"];
export const TIPOS_RIVAL = ["humanos", "esperpentos", "bestias", "centinelasEmisarios", "principes", "monarcas", "pj"];

/** Categorías de arma: filas de la tabla `armas` (REGLAS 1.6, p. 86). */
export const CATEGORIAS_ARMA = ["desarmado", "ligera", "pesada", "pistola", "rifle", "explosivo"];
export const HABILIDADES_ARMA = ["cuerpoACuerpo", "armasDistancia"];

/** Ciencia Torcida (REGLAS 1.10, pp. 113-121) y Ciencia Oscura (pp. 108-112). */
export const PODERES = ["telon", "tiempo", "totem", "traba", "trance", "transformacion", "transparencia", "trazo"];
export const FORMAS = ["obstaculo", "ofuscacion", "ocaso", "odio", "opresion", "oasis"];
export const RECUPERACIONES = ["inicioSesion", "inicioSesionSiInactivo", "nocheDescanso", "alDespertar", "alIrseBlanco", "alAgotarObjeto", "alBorrarTrazo"];
/** Recuperación por defecto de cada poder. Donde el manual da dos, la primera; el compendio pone la exacta. */
export const RECUPERACION_POR_PODER = {
  telon: "inicioSesionSiInactivo",
  tiempo: "inicioSesion",
  totem: "alAgotarObjeto",
  traba: "nocheDescanso",
  trance: "nocheDescanso",
  transformacion: "nocheDescanso",
  transparencia: "alIrseBlanco",
  trazo: "alBorrarTrazo"
};
export const TIPOS_DIFICULTAD_PODER = ["numero", "defensaMental", "horror", "mayorDefensaHorror", "horrorElegido"];

/** Nudos (REGLAS 1.8, D6). */
export const ESTADOS_NUDO = ["abierto", "entornado", "cerrado", "quemado"];
export const TIPOS_NUDO = ["personal", "comun", "reflejo"];

/** Ítems que puede tener cada tipo de actor (CONTRATOS 4.1-4.3). */
export const ITEMS_PERMITIDOS = {
  pj: ["habilidad", "virtud", "arma", "equipo", "poder"],
  pnj: ["arma", "equipo", "poder", "ritual", "capacidad"],
  crisalida: ["nudo"]
};

/** Fórmula de impacto: «NdS+B» con S = 6 (CONTRATOS 2). */
export const FORMULA_IMPACTO = /^[1-9]\d*d6(\+[1-9]\d*)?$/;
