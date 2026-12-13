/**
 * Ciudad Telaraña: cambio a mano del nivel de una habilidad del PJ (director, 2026-12-13).
 * Lo autoriza siempre la DJ en una ventana: con la experiencia (cobra al subir, devuelve al bajar; cantidad editable),
 * solo el nivel o rechazado. Un jugador lo pide por socket a la DJ activa; sin DJ conectada no se cambia.
 */
import { costeNiveles } from "../rules/personaje.mjs";

const EVENTO = "system.ciudad-telarana";
const ACCIONES = ["nivelSolicitar", "nivelRespuesta"];
let cola = Promise.resolve();

/** Desde la hoja: pide el cambio de nivel. */
export function solicitarCambioNivel(actor, clave, hasta) {
  const desde = actor.system.habilidades[clave]?.nivel;
  if (desde == null || hasta === desde) return;
  const dj = game.users.activeGM;
  if (!dj) return ui.notifications.warn("CT.Nivel.SinDJ", { localize: true });
  const datos = { actorUuid: actor.uuid, clave, hasta };
  if (dj.isSelf) return encolar(datos, game.user.id);
  game.socket.emit(EVENTO, { accion: "nivelSolicitar", datos }, { recipients: [dj.id] });
  ui.notifications.info("CT.Nivel.Enviada", { localize: true });
}

/** Reparto del socket. Devuelve true si el mensaje es de este módulo. */
export function alRecibirNivel(mensaje, remitenteId) {
  if (!ACCIONES.includes(mensaje?.accion)) return false;
  if (mensaje.accion === "nivelRespuesta") {
    if (game.users.get(remitenteId)?.isGM) avisar(mensaje.datos);
  } else if (game.users.activeGM?.isSelf) encolar(mensaje.datos, remitenteId);
  return true;
}

function avisar({ resultado, habilidad, hasta, px }) {
  const texto = game.i18n.format(`CT.Nivel.Resultado.${resultado}`, { habilidad: game.i18n.localize(habilidad), hasta, px });
  ui.notifications[resultado === "rechazado" ? "warn" : "info"](texto);
}

/** Una ventana cada vez en el cliente de la DJ. */
function encolar(datos, usuarioId) {
  cola = cola.then(() => autorizar(datos, usuarioId)).catch((error) => console.error(error));
  return cola;
}

async function autorizar({ actorUuid, clave, hasta }, usuarioId) {
  const usuario = game.users.get(usuarioId);
  const actor = await fromUuid(actorUuid).catch(() => null);
  const base = CONFIG.CT.habilidades[clave];
  if (!usuario || actor?.type !== "pj" || !base || !actor.testUserPermission(usuario, "OWNER")) return;
  if (!Number.isInteger(hasta) || hasta < 0 || hasta > 10) return;
  const desde = actor.system.habilidades[clave].nivel;
  if (hasta === desde) return;
  const sube = hasta > desde;
  const calculado = costeNiveles(desde, hasta);
  const experiencia = actor.system.experiencia;
  const habilidad = game.i18n.localize(base.etiqueta);
  const i18n = (clave, datos) => game.i18n.format(clave, datos);
  const pregunta = usuario.isSelf
    ? i18n(sube ? "CT.Nivel.Subir" : "CT.Nivel.Bajar", { actor: actor.name, habilidad, desde, hasta })
    : i18n(sube ? "CT.Nivel.PideSubir" : "CT.Nivel.PideBajar", { jugador: usuario.name, actor: actor.name, habilidad, desde, hasta });

  const eleccion = await foundry.applications.api.DialogV2.wait({
    window: { title: "CT.Nivel.Titulo" }, classes: ["ct", "ct-dialogo-tirada"], position: { width: 420 },
    content: `<div class="ct-tirada-dialogo"><p>${pregunta}</p>
      <label class="ct-campo"><span>${game.i18n.localize(sube ? "CT.Nivel.PxCobrar" : "CT.Nivel.PxDevolver")}</span>
        <input type="number" name="px" min="0" step="1" value="${calculado}"></label>
      <p class="ct-nivel-nota">${i18n("CT.Nivel.Disponible", { experiencia, calculado })}</p></div>`,
    render: (_evento, dialogo) => {
      const campo = dialogo.element.querySelector("input[name=px]");
      const boton = dialogo.element.querySelector("button[data-action=autorizar]");
      const comprobar = () => { boton.disabled = sube && (Number(campo.value) || 0) > experiencia; };
      campo.addEventListener("input", comprobar);
      comprobar();
    },
    buttons: [
      { action: "autorizar", label: "CT.Nivel.Autorizar", icon: "fa-solid fa-check", default: true,
        callback: (_e, boton) => ({ resultado: "autorizado", px: Math.max(0, Math.trunc(Number(boton.form.elements.px.value) || 0)) }) },
      { action: "soloNivel", label: "CT.Nivel.SoloNivel", icon: "fa-solid fa-arrow-right-arrow-left", callback: () => ({ resultado: "soloNivel", px: 0 }) },
      { action: "rechazar", label: "CT.Nivel.Rechazar", icon: "fa-solid fa-xmark", callback: () => ({ resultado: "rechazado", px: 0 }) },
    ],
    rejectClose: false,
  }) ?? { resultado: "rechazado", px: 0 };

  // Se vuelve a leer: la experiencia o el nivel pueden haber cambiado mientras la ventana estaba abierta.
  const actual = actor.system.experiencia;
  if (eleccion.resultado === "autorizado" && sube && eleccion.px > actual) {
    ui.notifications.warn(i18n("CT.Nivel.SinPx", { px: eleccion.px }));
    eleccion.resultado = "rechazado";
  }
  if (eleccion.resultado !== "rechazado") {
    const cambios = { [`system.habilidades.${clave}.nivel`]: hasta };
    if (eleccion.resultado === "autorizado") cambios["system.experiencia"] = actual + (sube ? -eleccion.px : eleccion.px);
    await actor.update(cambios);
  }
  if (!usuario.isSelf) {
    game.socket.emit(EVENTO, { accion: "nivelRespuesta", datos: { resultado: eleccion.resultado, habilidad: base.etiqueta, hasta, px: eleccion.px } },
      { recipients: [usuario.id] });
  }
}
