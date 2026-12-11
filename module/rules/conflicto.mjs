/** Motor de rondas y bandos sobre el estado plano del contrato 6.6 (pp. 93-102). */
import { CT } from "../config.mjs";
import { resolver } from "./dice.mjs";
import { bajarFila, dadosCritico, formulaProgresion, tirar } from "./impacto.mjs";
import { rivalCurioseo } from "./nudos.mjs";
import { estadoVida } from "./salud.mjs";

const filasRival = CT.tablas.tipoRival.filas;
const accionesDeTurno = ["accion", "ataqueFisico", "ataqueMental", "apoyar", "entorpecer"];
const nuevaRonda = numero => ({ numero, iniciativa: [], acciones: [], impactoPorBando: {}, ganador: null });
const rondaActual = estado => estado.rondas.at(-1);
const bandosActivos = estado => estado.bandos.filter(bando => !bando.eliminado);
const bandoDe = (estado, actorUuid) => estado.bandos.find(bando => bando.participantes.includes(actorUuid));
const tipoCombate = rival => typeof rival === "string" ? rival : rival?.tipoRival ?? CT.categoriasPnj[rival?.categoria]?.tipoRival;
const errorRegla = (clave, mensaje) => Object.assign(new RangeError(mensaje), { clave: `CT.Conflicto.Motivo.${clave}` });

export function reglasRival(rivales) {
  const tipos = (Array.isArray(rivales) ? rivales : [rivales]).map(tipoCombate);
  if (!tipos.length || tipos.some(tipo => !filasRival.some(({ clave }) => clave === tipo))) {
    throw errorRegla("TipoRival", "Tipo de rival desconocido.");
  }
  const rivalesPnj = filasRival.filter(({ clave }) => clave !== "pj");
  return structuredClone(rivalesPnj.findLast(({ clave }) => tipos.includes(clave)) ?? filasRival.at(-1));
}

export function crear({ tipoRival, bandos, objetivos = {}, curioseo = null, rondas }) {
  const ids = bandos.map(({ id }) => id);
  const participantes = bandos.flatMap(bando => bando.participantes);
  if (bandos.length < 2 || new Set(ids).size !== ids.length || new Set(participantes).size !== participantes.length) {
    throw errorRegla("Bandos", "El conflicto requiere bandos distintos y participantes sin repetir.");
  }
  const reglas = curioseo ? rivalCurioseo(curioseo.estadoInicial) : reglasRival(tipoRival);
  if (curioseo && (bandos.length !== 2 || !ids.includes("pj") ||
      bandos.some(({ id, participantes }) => (id === "pj") !== (participantes.length > 0)))) {
    throw errorRegla("BandosCurioseo", "Un curioseo requiere un bando PJ y un bando sin actores para el Nudo.");
  }
  if (reglas.rondasImpares && (!Number.isSafeInteger(rondas) || rondas < 1 || rondas % 2 !== 1)) {
    throw errorRegla("RondasImpares", "La DJ debe indicar un número impar de rondas para PJ contra PJ.");
  }
  if ((curioseo || reglas.paraGanar?.pj !== reglas.paraGanar?.rival) && !ids.includes("pj")) {
    throw errorRegla("SinBandoPJ", "La condición de victoria requiere un bando con id «pj».");
  }
  return {
    tipoRival: curioseo ? reglasRival(tipoRival ?? "humanos").clave : reglas.clave,
    objetivoPrincipal: objetivos.principal ?? "",
    objetivoSecundario: objetivos.secundario ?? "",
    bandos: bandos.map(({ id, nombre, participantes }) => ({ id, nombre: nombre ?? id, participantes: [...participantes], eliminado: false })),
    ronda: 1,
    rondasPrevistas: reglas.rondas ?? rondas,
    rondas: [nuevaRonda(1)],
    victorias: Object.fromEntries(ids.map(id => [id, 0])),
    terminado: false,
    ganador: null,
    ganadorSecundario: null,
    curioseo: curioseo ? { nudoUuid: curioseo.nudoUuid, estadoInicial: curioseo.estadoInicial } : null,
  };
}

export function ordenIniciativa(participantes, rng) {
  return participantes.map(({ actorUuid, iniciativa, veloz, condiciones = [] }) => {
    const aplicadas = veloz ? [...condiciones, { fuente: "veloz", tipo: "ventaja" }] : condiciones;
    const { total } = resolver({ puntuacion: iniciativa, dificultad: 0, condiciones: aplicadas }, rng);
    return { actorUuid, total };
  }).sort((a, b) => b.total - a.total);
}

function exigirEnCurso(estado) {
  if (estado.terminado) throw errorRegla("Terminado", "El conflicto ya terminó.");
}

/** Adjunta a la ronda su iniciativa ordenada. Los incapacitados se excluyen al construir la lista. */
export function iniciarRonda(estado, iniciativa) {
  exigirEnCurso(estado);
  const ronda = rondaActual(estado);
  if (ronda.iniciativa.length || ronda.acciones.length || !iniciativa.length) throw errorRegla("Iniciativa", "No se puede fijar la iniciativa.");
  const ids = iniciativa.map(({ actorUuid }) => actorUuid);
  if (new Set(ids).size !== ids.length || iniciativa.some(({ actorUuid, total }) => {
    const bando = bandoDe(estado, actorUuid);
    return !bando || bando.eliminado || !Number.isSafeInteger(total);
  })) throw errorRegla("Participante", "Participante o iniciativa no válidos.");
  const siguiente = structuredClone(estado);
  rondaActual(siguiente).iniciativa = iniciativa.map(({ actorUuid, total }) => ({ actorUuid, total })).sort((a, b) => b.total - a.total);
  return siguiente;
}

function incapacitado(salud) {
  if (!salud) return false;
  return (salud.vida != null && estadoVida(salud.vida, salud.fisico) !== "normal") ||
    (salud.voluntad != null && salud.voluntad <= CT.salud.trastornos.umbralVoluntad);
}

function turnoPendiente(estado, saludes) {
  const { iniciativa, acciones } = rondaActual(estado);
  return iniciativa.find(({ actorUuid }) => !bandoDe(estado, actorUuid)?.eliminado &&
    !incapacitado(saludes[actorUuid]) && !acciones.some(accion => accion.actorUuid === actorUuid));
}

export function condicionesAccion(estado, actorUuid) {
  return rondaActual(estado).acciones.flatMap(accion => {
    if (accion.objetivo !== actorUuid) return [];
    if (accion.tipoAccion === "apoyar") return [{ fuente: `apoyar:${accion.actorUuid}`, tipo: "ventaja" }];
    if (accion.tipoAccion === "entorpecer" && accion.resultadoTirada?.exito) {
      return [{ fuente: `entorpecer:${accion.actorUuid}`, tipo: "desventaja" }];
    }
    return [];
  });
}

function sumaImpacto(impacto) {
  return typeof impacto === "number" ? impacto : impacto?.total ?? 0;
}

export function registrarAccion(estado, accion, saludes = {}) {
  exigirEnCurso(estado);
  if (accion.horrorInicial && accion.tipoAccion === "ataqueMental") return structuredClone(estado);
  const { actorUuid, bando, tipoAccion, objetivo = null, resultadoTirada = null, impacto = 0 } = accion;
  const activo = turnoPendiente(estado, saludes);
  if (activo?.actorUuid !== actorUuid || bandoDe(estado, actorUuid)?.id !== bando || !accionesDeTurno.includes(tipoAccion)) {
    throw errorRegla("FueraDeTurno", "Acción fuera de turno o participante incorrecto.");
  }
  if (tipoAccion === "apoyar" || tipoAccion === "entorpecer") {
    const objetivoBando = bandoDe(estado, objetivo);
    if (!objetivoBando || objetivoBando.eliminado) throw errorRegla("Objetivo", "Objetivo del conflicto inválido.");
    if (tipoAccion === "apoyar") {
      const { acciones, iniciativa } = rondaActual(estado);
      if (objetivo === actorUuid || objetivoBando.id !== bando || incapacitado(saludes[objetivo]) ||
          !iniciativa.some(entrada => entrada.actorUuid === objetivo) || acciones.some(entrada => entrada.actorUuid === objetivo)) {
        throw errorRegla("Apoyo", "El apoyo requiere un aliado que aún no haya actuado.");
      }
    } else if (objetivoBando.id === bando) {
      throw errorRegla("Entorpecer", "Entorpecer requiere un rival.");
    }
  }
  const generaImpacto = tipoAccion !== "apoyar" && tipoAccion !== "entorpecer" && resultadoTirada?.exito !== false;
  const total = generaImpacto ? sumaImpacto(impacto) : 0;
  if (!Number.isSafeInteger(total) || total < 0) throw errorRegla("ImpactoAccion", "Impacto de la acción inválido.");
  const siguiente = structuredClone(estado);
  rondaActual(siguiente).acciones.push(structuredClone({ actorUuid, bando, tipoAccion, objetivo, resultadoTirada, impacto: total }));
  return siguiente;
}

/** Tira el impacto una sola vez. La protección se aplica a la fórmula antes de tirar. */
export function impactoAccion({
  tipoAccion, resultadoTirada, actor = {}, formulaArma, formulaImpacto, tablaProteccion, usarDadoArmaEnConflictos = false,
}, rng) {
  if (!resultadoTirada?.exito || tipoAccion === "apoyar" || tipoAccion === "entorpecer" || tipoAccion === "sacrificio") return null;
  const usaArma = usarDadoArmaEnConflictos && tipoAccion === "ataqueFisico" && formulaArma;
  const esHumano = actor.tipo === "pj" || tipoCombate(actor) === "humanos";
  const formula = formulaImpacto ?? (usaArma ? formulaArma
    : esHumano ? formulaProgresion(resultadoTirada.puntuacion) : actor.impactoAtaque);
  return tirar(tablaProteccion ? bajarFila(formula, tablaProteccion) : formula, dadosCritico(resultadoTirada.margen), rng);
}

/** Valida el reparto manual. Devuelve las asignaciones que el llamador puede aplicar a las fichas. */
export function aplicarAtaque(accion, asignaciones, saludes = {}) {
  if (accion.tipoAccion !== "ataqueFisico" && accion.tipoAccion !== "ataqueMental") throw new RangeError("La acción no es un ataque.");
  const recurso = accion.tipoAccion === "ataqueFisico" ? "vida" : "voluntad";
  const blancos = new Set();
  let total = 0;
  const reparto = asignaciones.map(({ actorUuid, cantidad, recurso: recursoSolicitado = recurso }) => {
    if (!actorUuid || blancos.has(actorUuid) || recursoSolicitado !== recurso || !Number.isSafeInteger(cantidad) || cantidad < 0) {
      throw new RangeError("Asignación de daño inválida.");
    }
    blancos.add(actorUuid);
    total += cantidad;
    return { actorUuid, recurso, cantidad };
  });
  if (total > sumaImpacto(accion.impacto)) throw new RangeError("El reparto supera el impacto de la acción.");
  return reparto.filter(({ actorUuid }) => saludes[actorUuid]?.[recurso] !== null);
}

function impactoRonda(estado) {
  const impacto = new Map(estado.bandos.map(({ id }) => [id, 0]));
  for (const accion of rondaActual(estado).acciones) impacto.set(accion.bando, impacto.get(accion.bando) + accion.impacto);
  return Object.fromEntries(impacto);
}

function extremos(ids, valor, comparar) {
  let mejor = [];
  for (const id of ids) {
    if (!mejor.length || comparar(valor(id), valor(mejor[0]))) mejor = [id];
    else if (valor(id) === valor(mejor[0])) mejor.push(id);
  }
  return mejor;
}

function primeroSinEmpate(ids, valor) {
  const primeros = extremos(ids, valor, (a, b) => a > b);
  return primeros.length === 1 ? primeros[0] : null;
}

function anularVictorias(estado, id) {
  for (const ronda of estado.rondas) {
    if (ronda.ganador === id) ronda.ganador = null;
  }
  estado.victorias[id] = 0;
}

/** Elimina al bando ya identificado de menor impacto acumulado. */
export function eliminarBando(estado, id) {
  if (!bandosActivos(estado).some(bando => bando.id === id)) throw errorRegla("BandoInactivo", "Bando activo desconocido.");
  const siguiente = structuredClone(estado);
  siguiente.bandos.find(bando => bando.id === id).eliminado = true;
  if (siguiente.victorias[id] > 0) siguiente.rondasPrevistas++;
  anularVictorias(siguiente, id);
  return siguiente;
}

function candidatosVictoria(estado, ids) {
  const { victorias, curioseo } = estado;
  if (curioseo) {
    const { paraGanar } = rivalCurioseo(curioseo.estadoInicial);
    return paraGanar === "siempre" ? ["pj"] : ids.filter(id => victorias[id] >= paraGanar);
  }
  const { paraGanar } = reglasRival(estado.tipoRival);
  if (paraGanar === "mayoria" || (!ids.includes("pj") && paraGanar.pj !== paraGanar.rival)) {
    const primero = primeroSinEmpate(ids, id => victorias[id]);
    return primero ? [primero] : [];
  }
  if (paraGanar.pj === "siempre" && ids.includes("pj")) return ["pj"];
  return ids.filter(id => victorias[id] >= (id === "pj" ? paraGanar.pj : paraGanar.rival));
}

function cerrarConGanador(estado, ganador, secundario) {
  estado.terminado = true;
  estado.ganador = ganador;
  estado.ganadorSecundario = secundario;
  return estado;
}

/** Resuelve empates de eliminación solo si la DJ elige a uno de los candidatos. */
export function cerrarRonda(estado, { rng, saludes = {}, eliminarEmpatado, ganadorPrincipal, impactoNudo } = {}) {
  exigirEnCurso(estado);
  const actual = rondaActual(estado);
  const sacrificio = actual.acciones.find(({ tipoAccion }) => tipoAccion === "sacrificio");
  if (!sacrificio && (!actual.iniciativa.length || turnoPendiente(estado, saludes))) throw errorRegla("TurnosPendientes", "Quedan turnos pendientes.");

  let siguiente = structuredClone(estado);
  let ronda = rondaActual(siguiente);
  const activos = bandosActivos(siguiente);
  const ids = activos.map(({ id }) => id);
  ronda.impactoPorBando = impactoRonda(siguiente);
  let totalNudo;
  if (siguiente.curioseo) {
    const numPj = ronda.iniciativa.filter(({ actorUuid }) => bandoDe(siguiente, actorUuid)?.id === "pj").length;
    const { impacto } = rivalCurioseo(siguiente.curioseo.estadoInicial, numPj);
    const nudo = ids.find(id => id !== "pj");
    totalNudo = impactoNudo ?? tirar(impacto, 0, rng).total;
    if (!Number.isSafeInteger(totalNudo) || totalNudo < 0) throw errorRegla("ImpactoNudo", "Impacto del Nudo inválido.");
    ronda.impactoPorBando[nudo] = totalNudo;
  }
  ronda.ganador = sacrificio?.bando ?? primeroSinEmpate(ids, id => ronda.impactoPorBando[id]);
  if (ronda.ganador) siguiente.victorias[ronda.ganador]++;

  if (activos.length > 2) {
    const ultimos = extremos(ids, id => siguiente.rondas.reduce((total, ronda) => total + (ronda.impactoPorBando[id] ?? 0), 0),
      (a, b) => a < b);
    if (ultimos.length > 1 && !ultimos.includes(eliminarEmpatado)) {
      const error = new RangeError("La DJ debe elegir el bando eliminado entre los empatados a menor impacto.");
      error.clave = "CT.Avisos.EmpateEliminacion";
      error.candidatos = ultimos;
      throw error;
    }
    siguiente = eliminarBando(siguiente, ultimos.length === 1 ? ultimos[0] : eliminarEmpatado);
    ronda = rondaActual(siguiente);
  }
  const restantes = bandosActivos(siguiente).map(({ id }) => id);
  if (siguiente.ronda >= siguiente.rondasPrevistas && restantes.length === 2) {
    const candidatos = candidatosVictoria(siguiente, restantes);
    if (candidatos.length === 1) return cerrarConGanador(siguiente, candidatos[0], ronda.ganador);
    if (candidatos.length > 1) {
      if (!candidatos.includes(ganadorPrincipal)) {
        const error = new RangeError("La DJ debe resolver la coincidencia de condiciones de victoria.");
        error.clave = "CT.Avisos.EmpateVictoria";
        error.candidatos = candidatos;
        if (totalNudo !== undefined) error.impactoNudo = totalNudo;
        throw error;
      }
      return cerrarConGanador(siguiente, ganadorPrincipal, ronda.ganador);
    }
  }
  if (siguiente.ronda >= siguiente.rondasPrevistas) {
    siguiente.rondasPrevistas += (siguiente.curioseo ? 1 : reglasRival(siguiente.tipoRival).desempate ?? 1);
  }
  siguiente.ronda++;
  siguiente.rondas.push(nuevaRonda(siguiente.ronda));
  return siguiente;
}

export function comprobarFin(estado, saludes = {}) {
  const siguiente = structuredClone(estado);
  if (siguiente.terminado) return siguiente;
  const enPie = [];
  for (const bando of bandosActivos(siguiente)) {
    if (bando.participantes.length && bando.participantes.every(actorUuid => incapacitado(saludes[actorUuid]))) {
      bando.eliminado = true;
    } else {
      enPie.push(bando.id);
    }
  }
  const ronda = rondaActual(siguiente);
  if (enPie.length > 1) {
    if (ronda.numero < siguiente.rondasPrevistas || !Object.keys(ronda.impactoPorBando).length) return siguiente;
    const candidatos = candidatosVictoria(siguiente, enPie);
    return candidatos.length === 1 ? cerrarConGanador(siguiente, candidatos[0], ronda.ganador) : siguiente;
  }
  if (!enPie.length) {
    const error = new RangeError("Todos los bandos están incapacitados. La DJ debe resolver el conflicto.");
    error.clave = "CT.Avisos.ConflictoSinBandosEnPie";
    throw error;
  }
  if (ronda.acciones.length) ronda.impactoPorBando = impactoRonda(siguiente);
  const ultima = ronda.acciones.length ? ronda : siguiente.rondas.at(-2);
  const ids = Object.keys(ultima?.impactoPorBando ?? {});
  const secundario = primeroSinEmpate(ids, id => ultima.impactoPorBando[id]);
  return cerrarConGanador(siguiente, enPie[0], secundario);
}

export function sacrificio(estado, bando, actorUuid = null) {
  exigirEnCurso(estado);
  const participante = bandosActivos(estado).find(activo => activo.id === bando);
  if (!participante || (bando !== "pj" && (estado.curioseo || estado.tipoRival !== "pj")) ||
      (actorUuid && !participante.participantes.includes(actorUuid)) ||
      rondaActual(estado).acciones.some(accion => accion.tipoAccion === "sacrificio")) {
    throw errorRegla("Sacrificio", "Sacrificio inválido para esta ronda.");
  }
  const siguiente = structuredClone(estado);
  const ronda = rondaActual(siguiente);
  ronda.acciones.push({ actorUuid, bando, tipoAccion: "sacrificio", objetivo: null, resultadoTirada: null, impacto: 0 });
  ronda.ganador = bando;
  return siguiente;
}

export function esUltimaRondaPosible(estado) {
  return !estado.terminado && estado.ronda === estado.rondasPrevistas;
}
