/**
 * Ciudad Telaraña: quemar un Nudo (CT-36, R-NU-03, p. 101). La mesa quema un Nudo entornado o cerrado y cada PJ presente
 * en la sesión recupera 1d6 de Voluntad. Lo hace la DJ porque cambia los PJ de todos (como la experiencia común, D6).
 */
import { quemar } from "../rules/nudos.mjs";
import { recuperar } from "./opciones.mjs";

const { DialogV2 } = foundry.applications.api;

export const puedeQuemar = (nudo) => game.user.isGM && nudo.parent?.type === "crisalida" && ["entornado", "cerrado"].includes(nudo.system.estado);

export async function quemarNudo(nudo) {
  if (!puedeQuemar(nudo)) return null;
  const miembros = [...nudo.parent.system.miembros].map((uuid) => fromUuidSync(uuid)).filter((a) => a?.type === "pj");
  if (!miembros.length) return ui.notifications.warn("CT.Quemar.SinMiembros", { localize: true }), null;
  const filas = miembros.map((a, n) => `<label class="ct-casilla"><input type="checkbox" name="p${n}" checked> ${foundry.utils.escapeHTML(a.name)}</label>`).join("");
  const datos = await DialogV2.prompt({
    window: { title: game.i18n.format("CT.Quemar.Titulo", { nombre: nudo.name }), icon: "fa-solid fa-fire" },
    classes: ["ct", "ct-dialogo-tirada"],
    content: `<p>${game.i18n.localize("CT.Quemar.Pregunta")}</p><fieldset>${filas}</fieldset>`,
    ok: { label: "CT.Quemar.Boton", icon: "fa-solid fa-fire", callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
    rejectClose: false
  });
  if (!datos) return null;
  const presentes = miembros.filter((a, n) => datos[`p${n}`]);
  if (!presentes.length) return ui.notifications.warn("CT.Quemar.SinPresentes", { localize: true }), null;

  const rolls = [];
  for (const _ of presentes) rolls.push(await new Roll(`1d${CONFIG.CT.nudos.carasAlQuemar}`).evaluate());
  let i = 0;
  const { estado, recuperaciones } = quemar(nudo.system.estado, presentes.map((a) => a.uuid), () => rolls[i++].total);
  await nudo.update({ "system.estado": estado });
  const lineas = [];
  for (const { actorUuid, cantidad } of recuperaciones) {
    const pj = presentes.find((a) => a.uuid === actorUuid);
    const { voluntad } = pj.system;
    const r = recuperar({ valor: voluntad.valor, max: voluntad.max, cantidad });
    if (!r.sinRecurso) await pj.update({ "system.voluntad.valor": r.valor });
    lineas.push(`<li>${game.i18n.format("CT.Atencion.RecuperaVoluntad", { nombre: foundry.utils.escapeHTML(pj.name), cantidad, antes: voluntad.valor ?? "—", despues: r.valor ?? "—" })}</li>`);
  }
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: nudo.parent }), rolls,
    content: `<div class="ct ct-mensaje-tirada"><header class="ct-mensaje-titulo"><i class="fa-solid fa-fire"></i> ${game.i18n.format("CT.Quemar.Mensaje", { nombre: foundry.utils.escapeHTML(nudo.name) })}</header><ul>${lineas.join("")}</ul></div>`
  });
}
