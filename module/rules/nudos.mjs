/** Estados, curioseos y costes de los Nudos (pp. 99-103). */
import { CT } from "../config.mjs";
import { lanzarDado } from "./dice.mjs";
import { leerFormula } from "./impacto.mjs";

const filas = CT.tablas.curioseo.filas;

function indiceEstado(estado) {
  const indice = filas.findIndex(({ clave }) => clave === estado);
  if (indice < 0) throw new RangeError("Estado del Nudo desconocido.");
  return indice;
}

export function alSalir(estado) {
  return filas[indiceEstado(estado) + 1]?.clave ?? estado;
}

export function peligroVencido(estado) {
  indiceEstado(estado);
  return estado === "cerrado" ? "entornado" : estado;
}

export function mejorar(estado) {
  const indice = indiceEstado(estado);
  return estado === "quemado" ? estado : filas[indice - 1]?.clave ?? estado;
}

export function costeComun(accion) {
  const { mejorarNudo, crearNudo } = CT.experiencia.gastos;
  if (accion === "mejorar") return mejorarNudo;
  if (accion === "crear") return crearNudo;
  throw new RangeError("Acción de experiencia común desconocida.");
}

export function rivalCurioseo(estado, numPj = 1) {
  const { dificultad, impacto, porPj, rondas, paraGanar } = filas[indiceEstado(estado)];
  if (!Number.isSafeInteger(numPj) || numPj < 1) throw new RangeError("El curioseo requiere al menos una PJ.");
  if (!porPj) return { dificultad, impacto, rondas, paraGanar };

  const { dados, bono } = leerFormula(impacto);
  const base = `${dados * numPj}d${CT.impacto.caras}`;
  return { dificultad, impacto: bono ? `${base}+${bono * numPj}` : base, rondas, paraGanar };
}

/** Recibe los UUID de las PJ presentes en la sesión. Recupera un d6 simple por PJ. */
export function quemar(estado, presentes, rng) {
  if (estado !== "entornado" && estado !== "cerrado") throw new RangeError("Este Nudo no se puede quemar.");
  const recuperaciones = [...new Set(presentes)].map(actorUuid => ({
    actorUuid, cantidad: lanzarDado(CT.nudos.carasAlQuemar, rng),
  }));
  return { estado: "quemado", recuperaciones };
}

export function trasCurioseo(conflicto, peligroDerrotado = false) {
  if (!conflicto.terminado || !conflicto.curioseo) throw new RangeError("El curioseo debe haber terminado.");
  const { estadoInicial } = conflicto.curioseo;
  return estadoInicial === "cerrado" && peligroDerrotado ? peligroVencido(estadoInicial) : alSalir(estadoInicial);
}
