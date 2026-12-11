/**
 * Ciudad Telaraña: opciones de una tirada de acción (CT-31). Sin Foundry.
 * Convierte lo elegido en el diálogo en la entrada de dice.resolver: puntuación, comparación y condiciones (D15, D20).
 */
import { CT } from "../config.mjs";
import { bajarFila, formulaEnTabla, leerFormula } from "../rules/impacto.mjs";
import { dificultadHemorragia, estadoVida } from "../rules/salud.mjs";

/** Condiciones que se cuentan solas, una por fuente (D15). Apoyo y entorpecimiento son de conflicto (CT-52); la apuesta, CT-33. */
export function condicionesAccion({ habilidad, virtud = null, criterioDJ = null, accionEquipo = false, trastorno = false, ciencia = null }) {
  const condiciones = [];
  if (virtud?.clave === "virtuoso" && virtud.habilidadElegida === habilidad) condiciones.push({ fuente: "virtuoso", tipo: "ventaja" });
  if (criterioDJ) condiciones.push({ fuente: "criterioDJ", tipo: criterioDJ });
  if (accionEquipo) condiciones.push({ fuente: "accionEquipo", tipo: "ventaja" }); // R-TI-08
  if (trastorno) condiciones.push({ fuente: "trastorno", tipo: "desventaja" }); // D7
  if (ciencia) condiciones.push({ fuente: "ciencia", tipo: ciencia });
  return condiciones;
}

/**
 * Puntuación de la tirada (R-PJ-03, R-PJ-06): atributo + nivel; sin la especialidad que hace falta, la DJ elige
 * tirar solo con el atributo o con puntuación 0. Con el atributo en blanco no se puede tirar (null).
 */
export function puntuacionAccion({ atributo, nivel, especialidad = "noHaceFalta" }) {
  if (especialidad === "faltaCero") return 0;
  if (atributo == null) return null;
  if (especialidad === "faltaAtributo") return atributo;
  return atributo + nivel;
}

/** D20: contra una dificultad basta igualar; contra una defensa hay que superar. */
export function comparacionAccion(contra) {
  return contra === "defensa" ? "superar" : "igualar";
}

/**
 * Desglose del mensaje (CT-32) a partir del resultado de dice.resolver: cada lanzamiento con su dado objetivo marcado,
 * las explosiones (p. 82) y los dados que forman la pifia (el objetivo y el siguiente; con dado alto, los tres, D1).
 */
export function desgloseAccion(resultado) {
  const indice = CT.tiradas.dadoObjetivo.indices[resultado.objetivo];
  const dePifia = (i) => resultado.objetivo === "alto" || i === indice || i === indice + 1;
  return {
    lanzamientos: resultado.lanzamientos.map((dados, n) => ({
      explosion: n > 0,
      dados: dados.map((valor, i) => ({ valor, objetivo: i === indice, pifia: resultado.pifia && n === 0 && dePifia(i) }))
    })),
    explota: resultado.lanzamientos.length > 1,
    suma: resultado.valores.join(" + ")
  };
}

/** Fórmula de impacto con protección (D5): baja una fila en su tabla, mínimo 1d6. Fuera de las tablas, la edita la DJ. */
export function formulaImpacto({ formula, tabla = null, proteccion = false }) {
  if (!leerFormula(formula)) return { error: "FormulaInvalida" };
  if (!proteccion) return { formula, base: formula, protegida: false };
  const enTabla = formulaEnTabla(formula, tabla ?? undefined);
  if (!enTabla) return { error: "ProteccionSinTabla" };
  return { formula: bajarFila(formula, enTabla.tabla), base: formula, protegida: true };
}

/** D19: el reparto entre blancos no supera el total; cantidades enteras y positivas, a Vida o a Voluntad. */
export function validarAsignaciones(asignaciones, total) {
  if (!Array.isArray(asignaciones) || !asignaciones.length) return { ok: false, error: "SinAsignaciones" };
  for (const a of asignaciones) {
    if (!a?.actorUuid || !["vida", "voluntad"].includes(a.recurso) || !Number.isSafeInteger(a.cantidad) || a.cantidad < 1) return { ok: false, error: "AsignacionInvalida" };
  }
  const suma = asignaciones.reduce((s, a) => s + a.cantidad, 0);
  return suma > total ? { ok: false, error: "SuperaTotal", suma } : { ok: true, suma };
}

/**
 * Daño a un recurso (pp. 87-91). Vida: guarda la herida más grave (hemorragia, R-IM-08) y el estado (R-IM-07).
 * Con el recurso en `null` (Monarcas y Príncipes, D4) no se descuenta nada.
 */
export function aplicarDanio({ recurso, valor, heridaMayor = 0, fisico = null }, cantidad) {
  if (valor == null) return { sinRecurso: true, valor };
  const despues = valor - cantidad;
  if (recurso !== "vida") return { valor: despues };
  return { valor: despues, heridaMayor: Math.max(heridaMayor, cantidad), estado: estadoVida(despues, fisico), hemorragia: dificultadHemorragia(Math.max(heridaMayor, cantidad)) };
}

/**
 * Recuperar Vida o Voluntad (CT-36, pp. 88, 91 y 101). Sin pasar del máximo (M-31); un valor ya por encima no baja.
 * Con `heridaMayor` (Vida del PJ): al volver al máximo, la herida más grave se reinicia a 0 (M-31). Con valor null, nada.
 */
export function recuperar({ valor, max = null, cantidad, heridaMayor = null }) {
  if (valor == null) return { sinRecurso: true, valor };
  const despues = max == null ? valor + cantidad : Math.max(valor, Math.min(max, valor + cantidad));
  const r = { valor: despues };
  if (heridaMayor != null) r.heridaMayor = max != null && despues >= max ? 0 : heridaMayor;
  return r;
}

/**
 * Horror (CT-35, pp. 89-90; decisión abierta 1, M-09). Condiciones de la tirada según quién tira: con `horrorTira`,
 * Valiente pone en desventaja la tirada del Horror (CONTRATOS 9.6); con `pjTira`, da ventaja al PJ.
 */
export function condicionesHorror({ modo, valiente = false, criterioDJ = null }) {
  const condiciones = [];
  if (criterioDJ) condiciones.push({ fuente: "criterioDJ", tipo: criterioDJ });
  if (valiente) condiciones.push({ fuente: "valiente", tipo: modo === "pjTira" ? "ventaja" : "desventaja" });
  return condiciones;
}

/** Pierde Voluntad si el Horror supera la Defensa mental (horrorTira) o si el PJ no supera el Horror (pjTira). */
export function horrorGana(resultado, modo) {
  return modo === "pjTira" ? !resultado.exito : resultado.exito;
}
