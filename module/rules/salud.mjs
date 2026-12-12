/** Consecuencias de perder Vida o Voluntad y reglas de recuperación (pp. 87-92). */
import { CT } from "../config.mjs";
import { lanzarDado, resolver } from "./dice.mjs";

export function estadoVida(valor, fisico) {
  if (valor == null || valor > CT.salud.vida.umbralInhabilitado) return "normal";
  if (fisico > 0 && valor <= -fisico) return "muerto";
  return "inhabilitado";
}

export function dificultadHemorragia(heridaMayor) {
  return CT.salud.hemorragia.dificultadBase + heridaMayor;
}

export function cruzaCero(antes, despues) {
  const { umbralVoluntad } = CT.salud.trastornos;
  return antes != null && despues != null && antes > umbralVoluntad && despues <= umbralVoluntad;
}

/** Recibe el contador previo, únicamente cuando cruzaCero devuelve true. */
export function trasCruzarCero(veces) {
  const { crucesParaPerderPj } = CT.salud.trastornos;
  const nuevoTotal = Math.min(veces + 1, crucesParaPerderPj);
  return { veces: nuevoTotal, trastorno: nuevoTotal < crucesParaPerderPj, perdido: nuevoTotal === crucesParaPerderPj };
}

export function recuperacionDiaria(reposo = false) {
  return reposo ? CT.salud.curacion.reposo : CT.salud.curacion.diaria;
}

/** Recuperación adicional de una atención sanitaria. La dificultad es la Vida actual. */
export function curacion({ puntuacion, vida, condiciones = [] }, rng) {
  const resultado = resolver({ puntuacion, dificultad: vida, condiciones }, rng);
  const recuperacion = resultado.exito ? lanzarDado(CT.salud.curacion.caras, rng) : 0;
  return { resultado, recuperacion };
}

export function resultadoTerapia(resultado) {
  if (!resultado.exito) return 0;
  return resultado.critico ? CT.salud.terapia.critico : CT.salud.terapia.normal;
}

/** Terapia (pp. 91 y 157): hay que superar la Voluntad actual, no basta igualarla (M-32). */
export function terapia({ puntuacion, voluntad, condiciones = [] }, rng) {
  const resultado = resolver({ puntuacion, dificultad: voluntad, comparacion: "superar", condiciones }, rng);
  return { resultado, recuperacion: resultadoTerapia(resultado) };
}

/** El éxito pertenece a quien tira. En modo pjTira, un fallo del PJ permite el impacto. */
export function tiradaHorror({
  horror, defensaMental, modo = CT.salud.horror.modoPorDefecto, condiciones = [], puntuacionPj, valiente = false,
}, rng) {
  if (modo !== "horrorTira" && modo !== "pjTira") {
    throw new RangeError("Modo de Horror desconocido.");
  }
  const tiraPj = modo === "pjTira";
  const condicionesAplicadas = valiente
    ? [...condiciones, { fuente: "valiente", tipo: tiraPj ? "ventaja" : "desventaja" }]
    : condiciones;
  const bonoDefensaMental = CT.personaje.derivados.defensaMental.bono;
  const conviccionPj = puntuacionPj ?? (Number.isSafeInteger(defensaMental) ? defensaMental - bonoDefensaMental : null);
  return resolver({
    puntuacion: tiraPj ? conviccionPj : horror,
    dificultad: tiraPj ? horror : defensaMental,
    comparacion: "superar",
    condiciones: condicionesAplicadas,
  }, rng);
}
