/**
 * Ciudad Telaraña: tirada de Horror (CT-35, pp. 89-91). La lanza la DJ desde la hoja del PJ.
 * Quién tira es el ajuste modoHorror (decisión abierta 1, M-09). Si el Horror gana, el impacto se tira en el mismo mensaje
 * y se descuenta de la Voluntad; al cruzar 0, PjData._preUpdate aplica D7 (trastorno o PJ perdido).
 */
import { dadoObjetivo } from "../rules/dice.mjs";
import { tiradaHorror } from "../rules/salud.mjs";
import { lanzar3d10 } from "./accion.mjs";
import { lanzarImpacto } from "./impacto.mjs";
import { aplicarDanio, condicionesHorror, desgloseAccion, formulaImpacto, horrorGana } from "./opciones.mjs";

const { DialogV2 } = foundry.applications.api;
const SISTEMA = "ciudad-telarana";
const RUTA = "systems/ciudad-telarana/templates/tiradas";
const render = (plantilla, datos) => foundry.applications.handlebars.renderTemplate(`${RUTA}/${plantilla}`, datos);

export const modoHorror = () => game.settings.get(SISTEMA, "modoHorror");

/** Orígenes del Horror: tabla de la p. 90, PNJ con Horror en su ficha u otro valor. */
function origenes() {
  const tabla = CONFIG.CT.tablas.horror.filas.map((f) => ({ valor: `${f.horror}|${f.formula}`, etiqueta: game.i18n.format("CT.Horror.Opcion", { horror: f.horror, formula: f.formula }) }));
  const pnj = game.actors.filter((a) => a.type === "pnj" && a.system.horror.valor != null && a.system.horror.impacto)
    .map((a) => ({ valor: `${a.system.horror.valor}|${a.system.horror.impacto}|${a.id}`, etiqueta: `${a.name} (${a.system.horror.valor}, ${a.system.horror.impacto})` }));
  return { tabla, pnj };
}

export async function dialogoHorror(victima) {
  if (!game.user.isGM) return null;
  const modo = modoHorror();
  const valiente = victima.items.some((i) => i.type === "virtud" && !i.system.negativa && i.system.clave === "valiente");
  const content = await render("dialogo-horror.hbs", { ...origenes(), modo, valiente, victima: victima.name });
  const datos = await DialogV2.prompt({
    window: { title: game.i18n.format("CT.Horror.Titulo", { nombre: victima.name }), icon: "fa-solid fa-ghost" },
    classes: ["ct", "ct-dialogo-tirada", "ct-dialogo-horror"],
    position: { width: 420 },
    content,
    ok: { label: "CT.Tirada.Tirar", icon: "fa-solid fa-dice-d10", callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      const otro = () => { for (const c of form.querySelectorAll("[data-otro]")) c.hidden = form.elements.origen.value !== "otro"; };
      form.addEventListener("change", otro);
      otro();
    },
    rejectClose: false
  });
  if (!datos) return null;
  const [horror, formula, pnjId] = datos.origen === "otro" ? [datos.horrorLibre, String(datos.formulaLibre ?? "").replace(/\s+/g, "")] : datos.origen.split("|");
  if (!Number.isSafeInteger(Number(horror)) || formulaImpacto({ formula }).error) return ui.notifications.warn("CT.Horror.Error.Datos", { localize: true }), null;
  return tirarHorror(victima, { horror: Number(horror), formula, fuente: pnjId ? game.actors.get(pnjId)?.name : null, criterioDJ: datos.criterioDJ || null, valiente, modo });
}

/** CT-41: el Horror de la ficha de un PNJ contra cada PJ marcado (solo la DJ). */
export async function horrorDesdePnj(pnj) {
  const { valor, impacto } = pnj.system.horror;
  if (!game.user.isGM || valor == null || !impacto) return null;
  const victimas = [...game.user.targets].map((t) => t.actor).filter((a) => a?.type === "pj");
  if (!victimas.length) return ui.notifications.warn("CT.Horror.SinBlancos", { localize: true }), null;
  for (const victima of victimas) {
    const valiente = victima.items.some((i) => i.type === "virtud" && !i.system.negativa && i.system.clave === "valiente");
    await tirarHorror(victima, { horror: valor, formula: impacto, fuente: pnj.name, valiente });
  }
}

export async function tirarHorror(victima, { horror, formula, fuente = null, criterioDJ = null, valiente = false, modo = modoHorror(), fuenteUuid = null, conflicto = null }) {
  const system = victima.system;
  const pjTira = modo === "pjTira";
  const puntuacionPj = system.habilidades.conviccion.puntuacion;
  if (pjTira ? puntuacionPj == null : system.defensaMental == null) return ui.notifications.warn("CT.Horror.Error.SinDefensa", { localize: true }), null;
  const condiciones = condicionesHorror({ modo, valiente, criterioDJ });
  const { rolls, rng } = await lanzar3d10(dadoObjetivo(condiciones));
  const resultado = tiradaHorror({ horror, defensaMental: system.defensaMental, modo, condiciones, puntuacionPj }, rng);
  const gana = horrorGana(resultado, modo);

  let impacto = null;
  if (gana) { // p. 89: tirada de impacto contra la Voluntad
    const lanzado = await lanzarImpacto(formula);
    rolls.push(...lanzado.rolls);
    const danio = aplicarDanio({ recurso: "voluntad", valor: system.voluntad.valor }, lanzado.tirada.total);
    impacto = { formula, ...lanzado.tirada, antes: system.voluntad.valor, despues: danio.valor, sinRecurso: !!danio.sinRecurso };
    if (!danio.sinRecurso) await victima.update({ "system.voluntad.valor": danio.valor });
  }

  const datos = {
    speaker: ChatMessage.getSpeaker({ actor: victima }),
    content: await render("mensaje-horror.hbs", { resultado, impacto, gana, modo, fuente, horror, victima: victima.name, desglose: desgloseAccion(resultado) }),
    rolls, sound: CONFIG.sounds.dice,
    flags: { [SISTEMA]: { tirada: { tipo: "horror", actorUuid: victima.uuid, resultado, contexto: { modo, horror, formula, fuente, fuenteUuid, conflicto }, impacto } } }
  };
  ChatMessage.applyRollMode(datos, game.settings.get("core", "rollMode"));
  return ChatMessage.create(datos);
}
