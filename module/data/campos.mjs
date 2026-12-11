/**
 * Ciudad Telaraña: atajos para declarar campos de los modelos de datos (CT-15).
 */
import { FORMULA_IMPACTO } from "./claves.mjs";

const { NumberField, StringField } = foundry.data.fields;

/** Entero obligatorio con valor inicial. */
export function entero(initial, opciones = {}) {
  return new NumberField({ required: true, nullable: false, integer: true, initial, ...opciones });
}

/** Entero que puede faltar (null). */
export function enteroNulo(initial = null, opciones = {}) {
  return new NumberField({ required: true, nullable: true, integer: true, initial, ...opciones });
}

/** Una clave de una lista cerrada. */
export function clave(choices, initial, opciones = {}) {
  return new StringField({ required: true, blank: false, choices, initial, ...opciones });
}

/** Clave que puede faltar (null). */
export function claveNula(choices, opciones = {}) {
  return new StringField({ required: true, blank: false, nullable: true, choices, initial: null, ...opciones });
}

/** Fórmula de impacto «NdS+B» (CONTRATOS 2), que puede faltar. */
export function formulaNula() {
  return new StringField({
    required: true, blank: false, nullable: true, initial: null,
    validate: (valor) => valor === null || FORMULA_IMPACTO.test(valor),
    validationError: "debe tener la forma NdS+B con S = 6, por ejemplo 2d6+1"
  });
}

/** Texto libre de una línea. */
export function texto() {
  return new StringField({ required: true, blank: true, initial: "" });
}
