/**
 * Ciudad Telaraña: opciones de una tirada de acción (CT-31). Sin Foundry.
 * Convierte lo elegido en el diálogo en la entrada de dice.resolver: puntuación, comparación y condiciones (D15, D20).
 */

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
