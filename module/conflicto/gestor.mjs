/**
 * Ciudad Telaraña: gestor de conflicto (CT-52, pp. 93-98). El estado (CONTRATOS 6.6) vive en un Combat de Foundry,
 * en flags["ciudad-telarana"].conflicto (D24). Solo lo escribe el cliente de la DJ activa; los jugadores tiran en su
 * cliente y piden por socket que se registre su acción. Las reglas son las de rules/conflicto.mjs.
 */
import * as reglas from "../rules/conflicto.mjs";
import { dadoObjetivo, resolver } from "../rules/dice.mjs";
import { dadosCritico, formulaProgresion } from "../rules/impacto.mjs";
import { rivalCurioseo, trasCurioseo } from "../rules/nudos.mjs";
import { estadoVida } from "../rules/salud.mjs";
import { dialogoAccion, dialogoAccionPnj, lanzar3d10 } from "../tiradas/accion.mjs";
import { lanzarImpacto, tirarImpacto } from "../tiradas/impacto.mjs";
import { formulaImpacto } from "../tiradas/opciones.mjs";
import { tirarHorror } from "../tiradas/horror.mjs";

const { DialogV2 } = foundry.applications.api;
const SISTEMA = "ciudad-telarana";
const EVENTO = `system.${SISTEMA}`;
const RUTA = "systems/ciudad-telarana/templates/conflicto";
const ACCIONES_SOCKET = ["conflictoRegistrar", "conflictoError"];
const render = (plantilla, datos) => foundry.applications.handlebars.renderTemplate(`${RUTA}/${plantilla}`, datos);
const aviso = (clave, datos) => ui.notifications.warn(game.i18n.format(clave, datos ?? {}));
const detalleRegla = (clave) => game.i18n.localize(
  typeof clave === "string" && clave.startsWith("CT.Conflicto.Motivo.") && game.i18n.has(clave)
    ? clave : "CT.Conflicto.Motivo.Inesperado"
);
const claveDeError = (error) => {
  if (!error?.clave) console.error(error);
  return error?.clave ?? "CT.Conflicto.Motivo.Inesperado";
};
const avisoDeError = (error, clave = "CT.Conflicto.Error.Regla") => aviso(clave, { error: detalleRegla(claveDeError(error)) });

export const estadoDe = (combat) => combat?.flags?.[SISTEMA]?.conflicto ?? null;
/** Los UUID llevan puntos: en las flags se guardan como lista de pares, no como claves. */
export const nombresDe = (combat) => Object.fromEntries(combat?.flags?.[SISTEMA]?.nombres ?? []);
export const conflictoActivo = () => game.combats.find((c) => estadoDe(c) && !estadoDe(c).terminado) ?? null;

/* -------------------------------------------- */
/*  Datos de los participantes                  */
/* -------------------------------------------- */

const tieneVirtud = (actor, clave) => actor?.items.some((i) => i.type === "virtud" && !i.system.negativa && i.system.clave === clave);

/** Vida, Voluntad y Físico de cada participante, para la incapacitación (D4: null no incapacita). */
export function saludes(estado) {
  const r = {};
  for (const uuid of estado.bandos.flatMap((b) => b.participantes)) {
    const a = fromUuidSync(uuid);
    if (!a) continue;
    r[uuid] = { vida: a.system.vida.valor, voluntad: a.system.voluntad.valor, fisico: a.type === "pj" ? a.system.atributos.fisico.valor : null };
  }
  return r;
}

const bandoDe = (estado, uuid) => estado.bandos.find((b) => b.participantes.includes(uuid));

/** El participante al que le toca, como en rules/conflicto (primero de la iniciativa sin actuar ni incapacitar). */
export function turnoActual(estado, salud = saludes(estado)) {
  if (estado.terminado) return null;
  const ronda = estado.rondas.at(-1);
  const incapacitado = (s) => !!s && ((s.vida != null && s.vida <= CONFIG.CT.salud.vida.umbralInhabilitado) || (s.voluntad != null && s.voluntad <= CONFIG.CT.salud.trastornos.umbralVoluntad));
  return ronda.iniciativa.find(({ actorUuid }) => !bandoDe(estado, actorUuid)?.eliminado && !incapacitado(salud[actorUuid])
    && !ronda.acciones.some((a) => a.actorUuid === actorUuid))?.actorUuid ?? null;
}

/** Fuentes de las condiciones del motor («apoyar:uuid»): cada aliado cuenta por separado (H07, D15) y Valioso suma otra (D25). */
function condicionesDeConflicto(estado, actor) {
  const c = reglas.condicionesAccion(estado, actor.uuid).flatMap((x) => {
    const [tipoFuente, quien] = x.fuente.split(":");
    if (tipoFuente !== "apoyar") return [{ fuente: `entorpecido:${quien}`, tipo: x.tipo }];
    const apoyo = [{ fuente: `apoyo:${quien}`, tipo: x.tipo }];
    if (tieneVirtud(fromUuidSync(quien), "valioso")) apoyo.push({ fuente: `valioso:${quien}`, tipo: "ventaja" });
    return apoyo;
  });
  if (tieneVirtud(actor, "ventajista") && reglas.esUltimaRondaPosible(estado)) c.push({ fuente: "ventajista", tipo: "ventaja" }); // D17
  return c;
}

/* -------------------------------------------- */
/*  Crear (DJ)                                  */
/* -------------------------------------------- */

export async function dialogoCrear() {
  if (!game.user.isGM) return null;
  const tokens = canvas.scene ? canvas.tokens.placeables.filter((t) => ["pj", "pnj"].includes(t.actor?.type)) : [];
  if (!tokens.length) return aviso("CT.Conflicto.Error.SinTokens"), null;
  const filas = tokens.map((t, n) => ({ n, nombre: t.name, bando: t.actor.type === "pj" ? "pj" : "rival" }));
  const nudos = game.actors.filter((a) => a.type === "crisalida").flatMap((a) => a.items.filter((i) => i.type === "nudo")
    .map((i) => ({ uuid: i.uuid, nombre: `${i.name} (${game.i18n.localize(`CT.EstadoNudo.${i.system.estado}`)})` })));
  const datos = await DialogV2.prompt({
    window: { title: "CT.Conflicto.Nuevo", icon: "fa-solid fa-swords" },
    classes: ["ct", "ct-dialogo-tirada", "ct-dialogo-conflicto"],
    position: { width: 480 },
    content: await render("crear.hbs", { filas, nudos }),
    ok: { label: "CT.Conflicto.Empezar", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object },
    rejectClose: false
  });
  if (!datos) return null;
  // Curioseo (CT-53, p. 101): el Nudo es un bando sin actores; solo entran los PJ del bando PJ
  const nudo = datos.curioseo ? fromUuidSync(datos.curioseo) : null;
  const elegidos = tokens.map((t, n) => ({ t, bando: datos[`bando.${n}`] })).filter((x) => x.bando && (!nudo || (x.bando === "pj" && x.t.actor.type === "pj")));
  const ids = ["pj", "rival", "tercero"].filter((id) => elegidos.some((x) => x.bando === id));
  const bandos = ids.map((id) => ({ id, nombre: game.i18n.localize(`CT.Conflicto.Bando.${id}`), participantes: elegidos.filter((x) => x.bando === id).map((x) => x.t.actor.uuid) }));
  if (nudo) bandos.push({ id: "nudo", nombre: nudo.name, participantes: [] });
  const pnj = elegidos.filter((x) => x.t.actor.type === "pnj").map((x) => ({ tipoRival: x.t.actor.system.tipoRival, categoria: x.t.actor.system.categoria }));
  let estado;
  try {
    estado = reglas.crear({ tipoRival: pnj.length ? pnj : nudo ? undefined : "pj", bandos, objetivos: { principal: datos.principal, secundario: datos.secundario },
      rondas: Number(datos.rondas) || undefined, curioseo: nudo ? { nudoUuid: nudo.uuid, estadoInicial: nudo.system.estado } : null });
  } catch (error) {
    return avisoDeError(error, "CT.Conflicto.Error.Crear"), null;
  }
  // D26 (H16): los tokens ocultos entran con un alias; su nombre real no se guarda en el Combat, que leen todos
  let n = 0;
  const nombres = elegidos.map((x) => [x.t.actor.uuid, x.t.document.hidden ? game.i18n.format("CT.Conflicto.Oculto", { n: ++n }) : x.t.name]);
  const ocultos = elegidos.filter((x) => x.t.document.hidden).map((x) => x.t.actor.uuid);
  const combat = await Combat.create({ scene: canvas.scene.id, active: true, flags: { [SISTEMA]: { conflicto: estado, nombres, ocultos } } });
  await combat.createEmbeddedDocuments("Combatant", elegidos.map((x) => ({ tokenId: x.t.id, sceneId: canvas.scene.id, actorId: x.t.actor.id, hidden: x.t.document.hidden })));
  return combat;
}

/* -------------------------------------------- */
/*  Iniciativa y cierre de ronda (DJ)           */
/* -------------------------------------------- */

/** Fusión normal: las listas se sustituyen enteras y el estado nunca pierde claves (recursive: false borraría los nombres). */
const guardar = (combat, estado) => combat.update({ [`flags.${SISTEMA}.conflicto`]: estado });

/** 1o3d10 + iniciativa de cada participante en pie (D14); Veloz da dado alto. Un mensaje con todas las tiradas. */
/** H10: las escrituras de un mismo conflicto se hacen de una en una (cada operación relee el estado al empezar). */
const colas = new Map();
function enCola(id, fn) {
  const turno = (colas.get(id) ?? Promise.resolve()).then(fn);
  const fin = turno.catch(() => {});
  colas.set(id, fin);
  fin.then(() => { if (colas.get(id) === fin) colas.delete(id); });
  return turno;
}

export const tirarIniciativa = (combat) => enCola(combat?.id, () => tirarIniciativaAhora(combat));
async function tirarIniciativaAhora(combat) {
  const estado = estadoDe(combat);
  if (!game.user.isGM || !estado || estado.terminado || estado.rondas.at(-1).iniciativa.length) return null;
  const salud = saludes(estado);
  const lista = [];
  const rolls = [];
  for (const bando of estado.bandos.filter((b) => !b.eliminado)) {
    for (const uuid of bando.participantes) {
      const a = fromUuidSync(uuid);
      const s = salud[uuid];
      if (!a || (s && ((s.vida != null && s.vida <= 0) || (s.voluntad != null && s.voluntad <= 0)))) continue;
      const condiciones = tieneVirtud(a, "veloz") ? [{ fuente: "veloz", tipo: "ventaja" }] : [];
      const lanzado = await lanzar3d10(dadoObjetivo(condiciones));
      rolls.push(...lanzado.rolls);
      const { total } = resolver({ puntuacion: a.system.iniciativa ?? 0, dificultad: 0, condiciones }, lanzado.rng);
      lista.push({ actorUuid: uuid, total });
    }
  }
  let siguiente;
  try {
    siguiente = reglas.iniciarRonda(estado, lista);
  } catch (error) {
    return avisoDeError(error), null;
  }
  const nombres = nombresDe(combat);
  const orden = siguiente.rondas.at(-1).iniciativa.map((e) => ({ nombre: nombres[e.actorUuid], total: e.total }));
  // D26: con tirada privada, el estado compartido y el registro de combate solo guardan el orden (n…1), no los totales
  if (game.settings.get("core", "rollMode") !== CONST.DICE_ROLL_MODES.PUBLIC) {
    const ronda = siguiente.rondas.at(-1);
    ronda.iniciativa = ronda.iniciativa.map((e, i, l) => ({ actorUuid: e.actorUuid, total: l.length - i }));
    ronda.iniciativaPrivada = true;
  }
  await guardar(combat, siguiente);
  for (const c of combat.combatants) {
    const e = siguiente.rondas.at(-1).iniciativa.find((x) => x.actorUuid === c.actor?.uuid);
    if (e) await c.update({ initiative: e.total });
  }
  const mensaje = { content: await render("mensaje-iniciativa.hbs", { ronda: siguiente.ronda, orden }), rolls, sound: CONFIG.sounds.dice };
  ChatMessage.applyRollMode(mensaje, game.settings.get("core", "rollMode")); // D26
  return ChatMessage.create(mensaje);
}

async function elegir(titulo, candidatos, nombres) {
  const datos = await DialogV2.prompt({
    window: { title: titulo },
    classes: ["ct", "ct-dialogo-tirada"],
    content: `<select name="id">${candidatos.map((id) => `<option value="${id}">${foundry.utils.escapeHTML(nombres[id] ?? id)}</option>`).join("")}</select>`,
    ok: { label: "CT.HojaCrisalida.Confirmar", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object },
    rejectClose: false
  });
  return datos?.id ?? null;
}

/** Cierra la ronda (impacto por bando, D18, eliminación y desempates); la DJ resuelve los empates que el manual no aclara. */
export const cerrarRonda = (combat) => enCola(combat?.id, () => cerrarRondaAhora(combat));
async function cerrarRondaAhora(combat) {
  const estado = estadoDe(combat);
  if (!game.user.isGM || !estado || estado.terminado) return null;
  const salud = saludes(estado);
  const opciones = { saludes: salud };
  const bandos = Object.fromEntries(estado.bandos.map((b) => [b.id, b.nombre]));
  let rolls = [];
  if (estado.curioseo) { // p. 101: el Nudo genera su impacto cada ronda; una sola tirada aunque la DJ tenga que resolver empates
    const numPj = estado.rondas.at(-1).iniciativa.filter((e) => bandoDe(estado, e.actorUuid)?.id === "pj").length;
    const lanzado = await lanzarImpacto(rivalCurioseo(estado.curioseo.estadoInicial, Math.max(1, numPj)).impacto);
    rolls = lanzado.rolls;
    opciones.impactoNudo = lanzado.tirada.total;
  }
  let siguiente;
  for (;;) {
    try {
      siguiente = reglas.cerrarRonda(estado, opciones);
      break;
    } catch (error) {
      if (!error.candidatos) return avisoDeError(error), null;
      const id = await elegir(game.i18n.localize(error.clave), error.candidatos, bandos);
      if (!id) return null;
      opciones[error.clave === "CT.Avisos.EmpateEliminacion" ? "eliminarEmpatado" : "ganadorPrincipal"] = id;
    }
  }
  siguiente = finalizar(siguiente, salud);
  await guardar(combat, siguiente);
  const cerrada = siguiente.rondas.find((r) => r.numero === estado.ronda);
  await anunciar(combat, siguiente, cerrada, rolls);
  return cambiarNudo(combat, siguiente);
}

/** Al terminar un curioseo el Nudo cambia de estado como si las PJ lo abandonaran (p. 102). Cerrado: la DJ dice si vencieron al peligro (p. 100). */
async function cambiarNudo(combat, estado) {
  if (!estado.terminado || !estado.curioseo || combat.getFlag(SISTEMA, "nudoCambiado")) return;
  await combat.setFlag(SISTEMA, "nudoCambiado", true);
  const nudo = fromUuidSync(estado.curioseo.nudoUuid);
  if (!nudo) return aviso("CT.Conflicto.Error.SinNudo");
  const antes = estado.curioseo.estadoInicial;
  const derrotado = antes === "cerrado" && await DialogV2.confirm({
    window: { title: "CT.Conflicto.CurioseoFin" }, yes: { label: "CT.Si" }, no: { label: "CT.No" }, content: `<p>${game.i18n.format("CT.Conflicto.PeligroDerrotado", { nudo: foundry.utils.escapeHTML(nudo.name) })}</p>`, rejectClose: false
  });
  const despues = trasCurioseo(estado, !!derrotado);
  if (despues !== nudo.system.estado) await nudo.update({ "system.estado": despues });
  const estadoTexto = (e) => game.i18n.localize(`CT.EstadoNudo.${e}`);
  return ChatMessage.create({ content: `<div class="ct ct-mensaje-tirada"><p>${game.i18n.format("CT.Conflicto.NudoCambia", { nudo: foundry.utils.escapeHTML(nudo.name), antes: estadoTexto(antes), despues: estadoTexto(despues) })}</p></div>` });
}

/** comprobarFin; si todos los bandos caen a la vez, la DJ resuelve a mano (M-29): se deja como está. */
function finalizar(estado, salud) {
  try {
    return reglas.comprobarFin(estado, salud);
  } catch (error) {
    aviso("CT.Avisos.ConflictoSinBandosEnPie");
    return estado;
  }
}

/** En un curioseo solo hay objetivo secundario si la DJ lo escribió. */
export const sinSecundario = (estado) => !!estado.curioseo && !estado.objetivoSecundario;

async function anunciar(combat, estado, ronda, rolls = []) {
  const bandos = Object.fromEntries(estado.bandos.map((b) => [b.id, b.nombre]));
  // D26: si un bando tiene tiradas privadas, su total sale como «?» en el mensaje público, que no lleva las cifras;
  // la DJ recibe además una copia susurrada con los totales
  const privado = (id) => !!ronda?.acciones?.some((a) => a.bando === id && a.resultadoTirada?.privada);
  const impactos = ronda ? Object.entries(ronda.impactoPorBando) : [];
  const contenido = (ocultar) => render("mensaje-ronda.hbs", {
    ronda: ronda && { numero: ronda.numero, impactos: impactos.map(([id, total]) => ({ nombre: bandos[id], total: ocultar && privado(id) ? "?" : total })), ganador: bandos[ronda.ganador] ?? null },
    terminado: estado.terminado, ganador: bandos[estado.ganador], secundario: sinSecundario(estado) ? null : bandos[estado.ganadorSecundario] ?? null,
    objetivos: { principal: estado.objetivoPrincipal, secundario: estado.objetivoSecundario },
    victorias: Object.entries(estado.victorias).map(([id, n]) => ({ nombre: bandos[id], n }))
  });
  const mensaje = await ChatMessage.create({ content: await contenido(true), rolls, ...(rolls.length ? { sound: CONFIG.sounds.dice } : {}) });
  if (impactos.some(([id]) => privado(id))) await ChatMessage.create({ content: await contenido(false), whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id) });
  return mensaje;
}

/** Tras aplicar daño (o cualquier cambio de salud), la DJ comprueba si algún bando ha quedado fuera. */
export async function revisarFin() {
  if (!game.users.activeGM?.isSelf) return;
  for (const combat of game.combats.filter((c) => estadoDe(c) && !estadoDe(c).terminado)) await enCola(combat.id, async () => {
    const estado = estadoDe(combat);
    if (!estado || estado.terminado) return;
    const siguiente = finalizar(estado, saludes(estado));
    if (siguiente.terminado || JSON.stringify(siguiente.bandos) !== JSON.stringify(estado.bandos)) {
      await guardar(combat, siguiente);
      if (siguiente.terminado) await anunciar(combat, siguiente, null), await cambiarNudo(combat, siguiente);
    }
  });
}

/** Sacrificio final (R-CO-11): la muerte voluntaria de un PJ gana la ronda. La DJ lo registra y el PJ muere (H03). */
export const registrarSacrificio = (combat) => enCola(combat?.id, () => registrarSacrificioAhora(combat));
async function registrarSacrificioAhora(combat) {
  const estado = estadoDe(combat);
  if (!game.user.isGM || !estado || estado.terminado) return null;
  const nombres = nombresDe(combat);
  const vivo = (a) => a?.type === "pj" && estadoVida(a.system.vida.valor, a.system.atributos.fisico.valor) !== "muerto";
  const pjs = estado.bandos.filter((b) => !b.eliminado).flatMap((b) => b.participantes).filter((u) => vivo(fromUuidSync(u)));
  const uuid = await elegir(game.i18n.localize("CT.Conflicto.Sacrificio"), pjs, nombres);
  if (!uuid) return null;
  let siguiente;
  try {
    siguiente = reglas.sacrificio(estado, bandoDe(estado, uuid).id, uuid);
  } catch (error) {
    return avisoDeError(error), null;
  }
  const actor = fromUuidSync(uuid);
  const confirmado = await DialogV2.confirm({ window: { title: "CT.Conflicto.Sacrificio" }, yes: { label: "CT.Si" }, no: { label: "CT.No" },
    content: `<p>${game.i18n.format("CT.Conflicto.SacrificioConfirmar", { nombre: foundry.utils.escapeHTML(nombres[uuid] ?? actor.name) })}</p>`, rejectClose: false });
  if (!confirmado || !vivo(actor)) return null;
  // Muere al llegar a −Físico (p. 87); con el Físico en blanco, a −1
  const muerte = -Math.max(1, actor.system.atributos.fisico.valor ?? 1);
  await actor.update({ "system.vida.valor": Math.min(actor.system.vida.valor ?? muerte, muerte) });
  await guardar(combat, siguiente);
}

/* -------------------------------------------- */
/*  El turno (cliente de quien actúa)           */
/* -------------------------------------------- */

const accionesRonda = ["accion", "ataqueFisico", "ataqueMental", "apoyar", "entorpecer"];

/** Elige la acción y la tira; con éxito tira el impacto (D2) y pide a la DJ que la registre. */
export async function actuar(combat) {
  const estado = estadoDe(combat);
  const uuid = estado && turnoActual(estado);
  const actor = uuid && fromUuidSync(uuid);
  if (!actor || !(actor.isOwner || game.user.isGM)) return null;
  const CT = CONFIG.CT;
  const nombres = nombresDe(combat);
  const bando = bandoDe(estado, uuid);
  const ronda = estado.rondas.at(-1);
  const otros = (mismo) => estado.bandos.filter((b) => !b.eliminado && (b.id === bando.id) === mismo).flatMap((b) => b.participantes).filter((u) => u !== uuid);
  const habilidades = actor.type === "pj"
    ? Object.entries(CT.habilidades).map(([clave, h]) => ({ valor: clave, etiqueta: game.i18n.localize(h.etiqueta) }))
    : actor.system.habilidades.map((h, n) => ({ valor: String(n), etiqueta: `${h.clave ? game.i18n.localize(CT.habilidades[h.clave].etiqueta) : h.nombre} (${h.puntuacion})` }));
  const usarArma = game.settings.get(SISTEMA, "dadoArmaConflicto") && !estado.curioseo; // en un curioseo no hay ataques
  // H02: una criatura con Horror en su ficha puede usarlo como ataque en su turno (solo la DJ, p. 98)
  const conHorror = game.user.isGM && actor.type === "pnj" && actor.system.horror?.valor != null && !!actor.system.horror?.impacto;
  const armas = usarArma ? actor.items.filter((i) => i.type === "arma").map((i) => ({ id: i.id, nombre: i.name })) : [];
  const datos = await DialogV2.prompt({
    window: { title: game.i18n.format("CT.Conflicto.Turno", { nombre: nombres[uuid] }), icon: "fa-solid fa-swords" },
    classes: ["ct", "ct-dialogo-tirada", "ct-dialogo-conflicto"],
    position: { width: 440 },
    content: await render("accion.hbs", {
      acciones: estado.curioseo ? ["accion", "apoyar"] : [...accionesRonda, ...(conHorror ? ["horror"] : [])], habilidades, armas, esDJ: game.user.isGM, curioseo: !!estado.curioseo,
      distancias: CT.tablas.distancia.filas,
      rivales: otros(false).map((u) => ({ uuid: u, nombre: nombres[u] })),
      aliados: otros(true).filter((u) => ronda.iniciativa.some((e) => e.actorUuid === u) && !ronda.acciones.some((a) => a.actorUuid === u)).map((u) => ({ uuid: u, nombre: nombres[u] }))
    }),
    ok: { label: "CT.Conflicto.Actuar", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object },
    rejectClose: false
  });
  if (!datos) return null;
  const tipoAccion = datos.tipoAccion;
  const objetivo = tipoAccion === "apoyar" ? datos.aliado : ["ataqueFisico", "ataqueMental", "entorpecer", "horror"].includes(tipoAccion) ? datos.rival : null;
  if (["apoyar", "ataqueFisico", "ataqueMental", "entorpecer", "horror"].includes(tipoAccion) && !objetivo) return aviso("CT.Conflicto.Error.SinObjetivo"), null;
  if (tipoAccion === "horror") { // H02: la tirada de Horror descuenta la Voluntad una vez y su impacto cuenta para la ronda como ataque mental
    const victima = fromUuidSync(objetivo);
    if (victima?.type !== "pj") return aviso("CT.Conflicto.Error.HorrorSoloPj"), null;
    const valiente = victima.items.some((i) => i.type === "virtud" && !i.system.negativa && i.system.clave === "valiente");
    const mensaje = await tirarHorror(victima, { horror: actor.system.horror.valor, formula: actor.system.horror.impacto, fuente: nombres[uuid], valiente,
      fuenteUuid: uuid, conflicto: { combatId: combat.id, ronda: estado.ronda, tipoAccion: "ataqueMental" } });
    if (!mensaje) return null;
    return solicitar({ combatId: combat.id, actorUuid: uuid, ronda: estado.ronda, tipoAccion: "ataqueMental", objetivo, mensajeId: mensaje.id, horror: true });
  }
  const pedir = (extra = {}) => solicitar({ combatId: combat.id, actorUuid: uuid, ronda: estado.ronda, tipoAccion, objetivo, ...extra });
  if (tipoAccion === "apoyar") return pedir();

  // Tirada: contra la defensa del blanco en los ataques (D2, D20); en el resto, la dificultad que diga la DJ
  const blanco = objetivo && fromUuidSync(objetivo);
  const defensa = tipoAccion === "ataqueFisico" ? blanco?.system.defensaFisica : tipoAccion === "ataqueMental" ? blanco?.system.defensaMental : null;
  const fijado = { condiciones: condicionesDeConflicto(estado, actor), conflicto: { combatId: combat.id, ronda: estado.ronda, tipoAccion }, ...(defensa != null ? { dificultad: defensa, contra: "defensa" } : {}) };
  // H04: el ataque físico va contra la Defensa física del blanco o contra una distancia (p. 85); contra la distancia basta igualar (D20)
  const distancia = tipoAccion === "ataqueFisico" && CT.tablas.distancia.filas.find((d) => d.clave === datos.contraFisico);
  if (distancia) Object.assign(fijado, { dificultad: distancia.dificultad, contra: "dificultad" });
  if (estado.curioseo) fijado.dificultad = rivalCurioseo(estado.curioseo.estadoInicial).dificultad; // p. 101: la del Nudo, basta igualar (D20)
  const mensaje = actor.type === "pj" ? await dialogoAccion(actor, datos.habilidad, fijado) : await dialogoAccionPnj(actor, Number(datos.habilidad), fijado);
  if (!mensaje) return null;
  const resultado = mensaje.flags[SISTEMA].tirada.resultado;
  if (!resultado.exito || tipoAccion === "entorpecer") return pedir({ mensajeId: mensaje.id });

  // Impacto (D2): una sola tirada; progresión para PJ y humanos, ficha para las criaturas; +1d6 por cada 10 de margen
  const arma = datos.arma && tipoAccion === "ataqueFisico" ? actor.items.get(datos.arma) : null;
  const humano = actor.type === "pj" || (actor.system.tipoRival ?? CT.categoriasPnj[actor.system.categoria].tipoRival) === "humanos";
  const formula = arma ? arma.system.formula ?? CT.tablas.armas.filas.find((f) => f.clave === arma.system.categoria)?.formula
    : humano || !actor.system.impactoAtaque ? formulaProgresion(resultado.puntuacion) : actor.system.impactoAtaque;
  // H06: la protección baja la fórmula en su propia tabla (el hacha 1d6+2 es de Armas, no de Riesgo)
  const tabla = arma ? "armas" : humano || !actor.system.impactoAtaque ? "progresion" : null;
  let calculada = formula ? formulaImpacto({ formula, tabla, proteccion: !!datos.proteccion }) : { error: "FormulaInvalida" };
  // D5 y H06: si la fórmula no está en ninguna tabla, quien marcó la protección la escribe ya reducida antes de consumir el turno
  if (calculada.error === "ProteccionSinTabla") {
    const reducida = await DialogV2.prompt({
      window: { title: "CT.Impacto.Titulo", icon: "fa-solid fa-shield-halved" }, classes: ["ct"], rejectClose: false,
      content: `<p>${game.i18n.format("CT.Impacto.FormulaReducida", { formula })}</p><input type="text" name="formula" value="${formula}">`,
      ok: { label: "CT.Impacto.Tirar", callback: (event, button) => button.form.elements.formula.value.replace(/\s+/g, "") }
    });
    if (reducida) calculada = formulaImpacto({ formula: reducida, tabla: null, proteccion: false });
  }
  if (calculada.error) return aviso(`CT.Impacto.Error.${calculada.error}`), pedir({ mensajeId: mensaje.id });
  const impacto = await tirarImpacto({ actor, mensajeAccion: mensaje, ...calculada, extra: dadosCritico(resultado.margen) });
  return pedir({ mensajeId: mensaje.id, impactoId: impacto?.id ?? null });
}

/* -------------------------------------------- */
/*  Socket: registro por la DJ                  */
/* -------------------------------------------- */

function solicitar(datos) {
  const dj = game.users.activeGM;
  if (!dj) return aviso("CT.Conflicto.Error.SinDJ"), null;
  if (dj.isSelf) return enCola(datos.combatId, () => registrar(datos, game.user.id));
  game.socket.emit(EVENTO, { accion: "conflictoRegistrar", datos }, { recipients: [dj.id] });
  return null;
}

export function alRecibirConflicto(mensaje, remitenteId) {
  if (!ACCIONES_SOCKET.includes(mensaje?.accion)) return false;
  if (mensaje.accion === "conflictoError") aviso("CT.Conflicto.Error.Regla", { error: detalleRegla(mensaje.datos?.error) });
  else if (game.users.activeGM?.isSelf) enCola(mensaje.datos?.combatId, () => registrar(mensaje.datos, remitenteId));
  return true;
}

/** Cliente de la DJ: comprueba quién pide, toma la tirada y el impacto de los mensajes (no del socket) y registra la acción. */
async function registrar(datos, usuarioId) {
  const usuario = game.users.get(usuarioId);
  const combat = game.combats.get(datos?.combatId);
  const estado = estadoDe(combat);
  const actor = fromUuidSync(datos?.actorUuid ?? "");
  const fallo = (error) => {
    if (usuarioId === game.user.id) return aviso("CT.Conflicto.Error.Regla", { error: detalleRegla(error) });
    game.socket.emit(EVENTO, { accion: "conflictoError", datos: { error } }, { recipients: [usuarioId] });
  };
  if (!usuario || !estado || !actor || !(usuario.isGM || actor.testUserPermission(usuario, "OWNER"))) return fallo("CT.Conflicto.Motivo.SinPermiso");
  if (datos.ronda !== estado.ronda) return fallo("CT.Conflicto.Motivo.RondaCambiada");
  const propio = (id) => { const m = game.messages.get(id ?? ""); return m && m.author?.id === usuarioId ? m : null; };
  const tirada = datos.mensajeId ? propio(datos.mensajeId)?.flags[SISTEMA]?.tirada : null;
  const horror = !!datos.horror; // H02: la tirada es de Horror, de la criatura que actúa contra el PJ objetivo
  const deQuien = horror ? tirada?.tipo === "horror" && datos.tipoAccion === "ataqueMental" && tirada.contexto?.fuenteUuid === datos.actorUuid && tirada.actorUuid === datos.objetivo
    : tirada?.tipo === "accion" && tirada.actorUuid === datos.actorUuid;
  // H10: la tirada es de este combate, de esta ronda y de este tipo de acción
  const enContexto = (c) => c?.combatId === combat.id && c.ronda === estado.ronda && c.tipoAccion === datos.tipoAccion;
  if (datos.tipoAccion !== "apoyar" && (!deQuien || !enContexto(tirada.contexto?.conflicto))) return fallo("CT.Conflicto.Motivo.TiradaNoValida");
  if (datos.tipoAccion === "apoyar" && (datos.mensajeId || datos.impactoId)) return fallo("CT.Conflicto.Motivo.TiradaNoValida");
  const impacto = datos.impactoId ? propio(datos.impactoId)?.flags[SISTEMA]?.tirada : null;
  if (datos.impactoId && (!impacto || impacto.tipo !== "impacto" || impacto.accionId !== datos.mensajeId)) return fallo("CT.Conflicto.Motivo.ImpactoNoValido");
  if (impacto && (!tirada?.resultado?.exito || datos.tipoAccion === "entorpecer")) return fallo("CT.Conflicto.Motivo.ImpactoNoValido");
  const r = tirada?.resultado;
  const origen = game.messages.get(datos.mensajeId ?? "");
  const privada = !!origen && (origen.blind || origen.whisper.length > 0); // D26: la ventana no enseña su resultado a los jugadores
  const salud = saludes(estado);
  try {
    let siguiente = reglas.registrarAccion(estado, {
      actorUuid: datos.actorUuid, bando: bandoDe(estado, datos.actorUuid)?.id, tipoAccion: datos.tipoAccion, objetivo: datos.objetivo ?? null,
      resultadoTirada: privada && r ? { exito: horror ? !!tirada.impacto : r.exito, privada } // D26: sin cifras en el estado compartido
        : horror ? { exito: !!tirada.impacto, total: r.total }
        : r ? { exito: r.exito, critico: r.critico, pifia: r.pifia, total: r.total, margen: r.margen, puntuacion: r.puntuacion } : null,
      impacto: horror ? tirada.impacto?.total ?? 0 : impacto?.resultado.total ?? 0
    }, salud);
    siguiente = finalizar(siguiente, salud);
    await guardar(combat, siguiente);
    if (siguiente.terminado) await anunciar(combat, siguiente, null), await cambiarNudo(combat, siguiente);
  } catch (error) {
    return fallo(claveDeError(error));
  }
}
