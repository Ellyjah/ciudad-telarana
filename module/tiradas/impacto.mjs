/**
 * Ciudad Telaraña: impacto y daño fuera de conflicto desde el chat (CT-34, pp. 84-87).
 * «Tirar impacto» en el mensaje de una acción y «Aplicar daño» en el de impacto: solo el autor del mensaje o la DJ (D19).
 * El daño lo aplica el cliente de la DJ activa (también el que pide la propia DJ), que vuelve a comprobarlo todo.
 */
import { formulaProgresion, leerFormula, tirar } from "../rules/impacto.mjs";
import { aplicarDanio, formulaImpacto, validarAsignaciones } from "./opciones.mjs";

const { DialogV2 } = foundry.applications.api;
const SISTEMA = "ciudad-telarana";
const EVENTO = `system.${SISTEMA}`;
const RUTA = "systems/ciudad-telarana/templates/tiradas";
const render = (plantilla, datos) => foundry.applications.handlebars.renderTemplate(`${RUTA}/${plantilla}`, datos);

const tiradaDe = (mensaje) => mensaje?.flags?.[SISTEMA]?.tirada ?? null;

/** D19: solo quien tiró o la DJ. */
export function puedeGestionar(mensaje, usuario = game.user) {
  return usuario.isGM || mensaje.author?.id === usuario.id;
}

/* -------------------------------------------- */
/*  Tirar impacto                               */
/* -------------------------------------------- */

/** Opciones de fórmula: armas del PJ, tablas de armas y riesgo, progresión de la tirada y fórmula libre. */
function origenes(actor, resultado) {
  const CT = CONFIG.CT;
  const fila = (tabla, f) => ({ valor: `${tabla}|${f.formula}`, etiqueta: `${game.i18n.localize(f.etiqueta)} (${f.formula})` });
  const armas = (actor?.items ?? []).filter((i) => i.type === "arma").map((i) => {
    const formula = i.system.formula ?? CT.tablas.armas.filas.find((f) => f.clave === i.system.categoria)?.formula;
    return { valor: `${i.system.formula ? "" : "armas"}|${formula}`, etiqueta: `${i.name} (${formula})` };
  });
  const progresion = formulaProgresion(resultado?.puntuacion);
  const ficha = actor?.type === "pnj" && actor.system.impactoAtaque ? { valor: `|${actor.system.impactoAtaque}`, etiqueta: `${actor.name} (${actor.system.impactoAtaque})` } : null;
  return {
    ficha, // CT-41: impacto de la ficha de la criatura (D2); sin tabla: con protección se busca en todas
    armas,
    tablaArmas: CT.tablas.armas.filas.map((f) => fila("armas", f)),
    riesgo: CT.tablas.riesgo.filas.map((f) => fila("riesgo", f)),
    progresion: progresion ? { valor: `progresion|${progresion}`, etiqueta: `${resultado.puntuacion} → ${progresion}` } : null
  };
}

export async function dialogoImpacto(mensajeAccion) {
  const t = tiradaDe(mensajeAccion);
  if (!t || !puedeGestionar(mensajeAccion)) return null;
  const actor = await fromUuid(t.actorUuid).catch(() => null);
  const resultado = t.resultado;
  const content = await render("dialogo-impacto.hbs", { ...origenes(actor, resultado), extraPosible: resultado.critico || resultado.pifia });
  const opciones = await DialogV2.prompt({
    window: { title: "CT.Impacto.Titulo", icon: "fa-solid fa-burst" },
    classes: ["ct", "ct-dialogo-tirada", "ct-dialogo-impacto"],
    position: { width: 420 },
    content,
    ok: { label: "CT.Impacto.Tirar", icon: "fa-solid fa-dice-six", callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      const libre = () => { form.querySelector("[name=formulaLibre]").closest("label").hidden = form.elements.origen.value !== "|libre"; };
      form.addEventListener("change", libre);
      libre();
    },
    rejectClose: false
  });
  if (!opciones) return null;
  const [tabla, valor] = opciones.origen.split("|");
  const formula = valor === "libre" ? String(opciones.formulaLibre ?? "").replace(/\s+/g, "") : valor;
  const calculada = formulaImpacto({ formula, tabla: tabla || null, proteccion: !!opciones.proteccion });
  if (calculada.error) return ui.notifications.warn(`CT.Impacto.Error.${calculada.error}`, { localize: true }), null;
  return tirarImpacto({ actor, mensajeAccion, ...calculada, extra: opciones.extra ? CONFIG.CT.impacto.dadosExtraFueraConflicto : 0 });
}

/** Un Roll «1d6x» por dado (la cadena de explosiones queda en orden) e impacto.tirar con esos valores (R-IM-01). */
export async function lanzarImpacto(formula, extra = 0) {
  const { dados } = leerFormula(formula);
  const rolls = [];
  const valores = [];
  for (let n = 0; n < dados + extra; n++) {
    const roll = await new Roll(`1d${CONFIG.CT.impacto.caras}x`).evaluate();
    rolls.push(roll);
    valores.push(...roll.dice[0].results.map((r) => r.result));
  }
  let i = 0;
  return { rolls, tirada: tirar(formula, extra, () => valores[i++]) };
}

export async function tirarImpacto({ actor, mensajeAccion = null, formula, base, protegida, extra = 0 }) {
  const { rolls, tirada } = await lanzarImpacto(formula, extra);
  const resultado = { formula, base, protegida, extra, ...tirada };
  const datos = {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: await render("mensaje-impacto.hbs", { resultado }),
    rolls, sound: CONFIG.sounds.dice,
    flags: { [SISTEMA]: { tirada: { tipo: "impacto", actorUuid: actor?.uuid ?? null, accionId: mensajeAccion?.id ?? null, resultado, asignaciones: null } } }
  };
  ChatMessage.applyRollMode(datos, game.settings.get("core", "rollMode"));
  return ChatMessage.create(datos);
}

/* -------------------------------------------- */
/*  Aplicar daño                                */
/* -------------------------------------------- */

/** Blancos: los tokens marcados por el usuario y, para el daño por riesgo, el propio PJ que tiró. */
async function candidatos(mensaje) {
  const lista = [];
  for (const token of game.user.targets) if (token.actor) lista.push({ actorUuid: token.actor.uuid, nombre: token.name });
  const propio = await fromUuid(tiradaDe(mensaje).actorUuid ?? "").catch(() => null);
  if (propio && !lista.some((c) => c.actorUuid === propio.uuid)) lista.push({ actorUuid: propio.uuid, nombre: propio.name, propio: true });
  return lista;
}

export async function dialogoDanio(mensaje) {
  const t = tiradaDe(mensaje);
  if (!t || t.asignaciones || !puedeGestionar(mensaje)) return null;
  const total = t.resultado.total;
  const filas = (await candidatos(mensaje)).map((c, n) => ({ ...c, n, cantidad: n === 0 ? total : 0 }));
  const content = await render("dialogo-danio.hbs", { filas, total });
  const datos = await DialogV2.prompt({
    window: { title: "CT.Danio.Titulo", icon: "fa-solid fa-heart-crack" },
    classes: ["ct", "ct-dialogo-tirada", "ct-dialogo-danio"],
    position: { width: 440 },
    content,
    ok: { label: "CT.Danio.Aplicar", icon: "fa-solid fa-check", callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
    rejectClose: false
  });
  if (!datos) return null;
  const asignaciones = filas.map((f) => ({ actorUuid: f.actorUuid, recurso: datos[`recurso.${f.n}`], cantidad: Number(datos[`cantidad.${f.n}`]) || 0 })).filter((a) => a.cantidad > 0);
  const valida = validarAsignaciones(asignaciones, total);
  if (!valida.ok) return ui.notifications.warn(`CT.Danio.Error.${valida.error}`, { localize: true }), null;
  return solicitarComoDJ("aplicarDanio", { mensajeId: mensaje.id, asignaciones });
}

/** Envía la petición a la DJ activa; si el usuario es esa DJ, la ejecuta aquí. */
function solicitarComoDJ(accion, datos) {
  const dj = game.users.activeGM;
  if (!dj) return ui.notifications.warn("CT.Danio.SinDJ", { localize: true }), null;
  if (dj.isSelf) return ejecutarComoDJ(accion, datos, game.user.id);
  game.socket.emit(EVENTO, { accion, datos }, { recipients: [dj.id] });
  return null;
}

/** Cliente de la DJ activa. Devuelve true si la acción es de este módulo (para el reparto del socket). */
export function alRecibirComoDJ(mensaje, remitenteId) {
  if (!["aplicarDanio", "cortarHemorragia"].includes(mensaje?.accion)) return false;
  if (game.users.activeGM?.isSelf) ejecutarComoDJ(mensaje.accion, mensaje.datos, remitenteId);
  return true;
}

async function ejecutarComoDJ(accion, datos, usuarioId) {
  const usuario = game.users.get(usuarioId);
  const mensaje = game.messages.get(datos?.mensajeId);
  const t = tiradaDe(mensaje);
  if (!usuario || !t || !puedeGestionar(mensaje, usuario)) return console.warn(`Ciudad Telaraña | ${accion} rechazada`, datos);
  if (accion === "cortarHemorragia") return cortarHemorragia(t);
  if (t.tipo !== "impacto" || t.asignaciones) return console.warn("Ciudad Telaraña | daño ya aplicado o mensaje no válido");
  const valida = validarAsignaciones(datos.asignaciones, t.resultado.total);
  if (!valida.ok) return console.warn("Ciudad Telaraña | reparto no válido", valida);

  const resumen = [];
  for (const a of datos.asignaciones) {
    const actor = await fromUuid(a.actorUuid).catch(() => null);
    if (!actor || !["pj", "pnj"].includes(actor.type)) continue;
    const system = actor.system;
    const pj = actor.type === "pj";
    const r = aplicarDanio({
      recurso: a.recurso, valor: system[a.recurso].valor,
      heridaMayor: pj ? system.salud.heridaMayor : 0, fisico: pj ? system.atributos.fisico.valor : null
    }, a.cantidad);
    const fila = { nombre: actor.name, recurso: a.recurso, cantidad: a.cantidad, antes: system[a.recurso].valor, ...r };
    if (!r.sinRecurso) {
      const cambios = { [`system.${a.recurso}.valor`]: r.valor };
      if (pj && a.recurso === "vida") cambios["system.salud.heridaMayor"] = r.heridaMayor;
      await actor.update(cambios);
    }
    if (!pj) delete fila.hemorragia;
    resumen.push(fila);
  }
  const asignaciones = datos.asignaciones;
  const content = await render("mensaje-impacto.hbs", {
    resultado: t.resultado, resumen
  });
  await mensaje.update({ content, [`flags.${SISTEMA}.tirada.asignaciones`]: asignaciones });
}

/* -------------------------------------------- */
/*  Hemorragia (R-IM-08)                        */
/* -------------------------------------------- */

/** Tras una tirada de cortar la hemorragia con éxito, el paciente deja de sangrar (todas sus heridas). */
export function trasTiradaHemorragia(mensaje) {
  const t = tiradaDe(mensaje);
  if (!t?.contexto?.hemorragiaDe || !t.resultado.exito) return;
  solicitarComoDJ("cortarHemorragia", { mensajeId: mensaje.id });
}

async function cortarHemorragia(t) {
  if (t.tipo !== "accion" || !t.resultado.exito || !t.contexto?.hemorragiaDe) return;
  const paciente = await fromUuid(t.contexto.hemorragiaDe).catch(() => null);
  if (paciente?.type !== "pj" || t.resultado.dificultad < CONFIG.CT.salud.hemorragia.dificultadBase + paciente.system.salud.heridaMayor) return;
  await paciente.update({ "system.salud.sangrando": false });
  ui.notifications.info(game.i18n.format("CT.Hemorragia.Cortada", { nombre: paciente.name }));
}

/* -------------------------------------------- */
/*  Botones del chat                            */
/* -------------------------------------------- */

/** Gancho renderChatMessageHTML: conecta los botones y los quita a quien no puede usarlos (D19). */
export function botonesMensaje(mensaje, html) {
  for (const boton of html.querySelectorAll("[data-ct-boton]")) {
    if (!puedeGestionar(mensaje) || (boton.dataset.ctBoton === "danio" && tiradaDe(mensaje)?.asignaciones)) {
      boton.remove();
      continue;
    }
    boton.addEventListener("click", (event) => {
      event.preventDefault();
      if (boton.dataset.ctBoton === "impacto") dialogoImpacto(mensaje);
      else if (boton.dataset.ctBoton === "danio") dialogoDanio(mensaje);
    });
  }
}
