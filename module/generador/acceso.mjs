/**
 * Ciudad Telaraña: acceso de los jugadores al generador (CT-25, CONTRATOS 3 y 7.1, D22).
 * Ajustes generadorActivo y generadorJugadores con su menú; creación por socket en el cliente de la DJ.
 * Los jugadores no reciben el permiso ACTOR_CREATE: la DJ comprueba al remitente (lo pone el servidor) y crea el PJ.
 */
import { crearPj } from "./generador.mjs";
import { alRecibirComoDJ } from "../tiradas/impacto.mjs";
import { alRecibirConflicto } from "../conflicto/gestor.mjs";
import { alRecibirNivel } from "../sheets/nivel.mjs";

const SISTEMA = "ciudad-telarana";
const EVENTO = `system.${SISTEMA}`;
const ESPERA_MS = 20000;
const pendientes = new Map();

export function puedeUsarGenerador(usuario = game.user) {
  if (usuario.isGM) return true;
  return game.settings.get(SISTEMA, "generadorActivo") && game.settings.get(SISTEMA, "generadorJugadores").includes(usuario.id);
}

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/** Menú de la configuración del sistema: activar el generador y elegir los jugadores autorizados. */
class MenuGenerador extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "ct-menu-generador",
    tag: "form",
    classes: ["ct", "ct-menu-generador"],
    window: { title: "CT.Generador.Menu.Titulo", icon: "fa-solid fa-user-plus" },
    position: { width: 420 },
    form: { handler: MenuGenerador.#guardar, closeOnSubmit: true }
  };

  static PARTS = { menu: { template: "systems/ciudad-telarana/templates/generador/menu.hbs" } };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const autorizados = game.settings.get(SISTEMA, "generadorJugadores");
    return Object.assign(context, {
      activo: game.settings.get(SISTEMA, "generadorActivo"),
      jugadores: game.users.filter((u) => !u.isGM).map((u) => ({ id: u.id, nombre: u.name, autorizado: autorizados.includes(u.id) }))
    });
  }

  static async #guardar(event, form, formData) {
    const datos = formData.object;
    await game.settings.set(SISTEMA, "generadorActivo", !!datos.activo);
    await game.settings.set(SISTEMA, "generadorJugadores", game.users.filter((u) => !u.isGM && datos[`jugador.${u.id}`]).map((u) => u.id));
  }
}

export function registrarAjustesGenerador() {
  const redibujar = () => ui.actors?.render();
  game.settings.register(SISTEMA, "generadorActivo", { scope: "world", config: false, type: Boolean, default: false, onChange: redibujar });
  game.settings.register(SISTEMA, "generadorJugadores", { scope: "world", config: false, type: Array, default: [], onChange: redibujar });
  game.settings.registerMenu(SISTEMA, "menuGenerador", {
    name: "CT.Generador.Menu.Nombre", label: "CT.Generador.Menu.Boton", hint: "CT.Generador.Menu.Pista",
    icon: "fa-solid fa-user-plus", type: MenuGenerador, restricted: true
  });
}

/** Cliente de la DJ activa: comprueba al remitente y crea el PJ. Cliente del jugador: recibe la respuesta. */
async function alRecibir(mensaje, remitenteId) {
  if (alRecibirComoDJ(mensaje, remitenteId) || alRecibirConflicto(mensaje, remitenteId) || alRecibirNivel(mensaje, remitenteId)) return; // CT-34: daño y hemorragia
  if (mensaje?.accion === "resultadoCrearPj") {
    const pendiente = pendientes.get(mensaje.id);
    if (!pendiente || !game.users.get(remitenteId)?.isGM) return; // H12: solo vale la respuesta de una DJ
    pendientes.delete(mensaje.id);
    clearTimeout(pendiente.temporizador);
    return pendiente.resolver(mensaje);
  }
  if (mensaje?.accion !== "crearPj" || !game.users.activeGM?.isSelf) return;
  // H12: una creación cada vez (cada una revalida la Crisálida) y, si el jugador reintenta la misma, la respuesta de la primera
  const clave = `${remitenteId}.${mensaje.id}`;
  if (!atendidas.has(clave)) { colaCreacion = colaCreacion.then(() => crearSolicitado(mensaje, remitenteId)); atendidas.set(clave, colaCreacion); }
  const resultado = await atendidas.get(clave);
  game.socket.emit(EVENTO, { accion: "resultadoCrearPj", id: mensaje.id, ...resultado }, { recipients: [remitenteId] });
}

const atendidas = new Map();
let colaCreacion = Promise.resolve();

/** Cliente de la DJ: crea el PJ pedido y devuelve la respuesta para el jugador. */
async function crearSolicitado(mensaje, remitenteId) {
  const responder = (resultado) => resultado;
  const usuario = game.users.get(remitenteId);
  if (!usuario || !puedeUsarGenerador(usuario)) return responder({ ok: false, motivo: "CT.Generador.Error.NoAutorizado" });
  const datos = mensaje.datos;
  if (datos?.crisalida) {
    const crisalida = await fromUuid(datos.crisalida).catch(() => null);
    if (!crisalida?.testUserPermission(usuario, "OBSERVER")) return responder({ ok: false, motivo: "CT.Generador.Error.CrisalidaNoPermitida" });
  }
  try {
    const resultado = await crearPj(datos, { propietario: usuario.id });
    if (!resultado.ok) return responder({ ok: false, motivo: "CT.Generador.Error.Incompleto", errores: resultado.errores });
    ui.notifications.info(game.i18n.format("CT.Generador.CreadoPara", { nombre: resultado.actor.name, jugador: usuario.name }));
    return responder({ ok: true, actorUuid: resultado.actor.uuid });
  } catch (error) {
    console.error(error);
    return responder({ ok: false, motivo: "CT.Generador.Error.Fallo" });
  }
}

/** Desde el cliente del jugador: pide a la DJ activa que cree el PJ. Sin DJ conectada, no envía nada. */
export function solicitarCreacion(datos) {
  const dj = game.users.activeGM;
  if (!dj) return Promise.resolve({ ok: false, motivo: "CT.Generador.SinDJ" });
  // H12: si la petición anterior con los mismos datos quedó sin respuesta, se reintenta con el mismo identificador
  const firma = JSON.stringify(datos);
  const id = ultimaSinRespuesta?.firma === firma ? ultimaSinRespuesta.id : foundry.utils.randomID();
  ultimaSinRespuesta = null;
  return new Promise((resolver) => {
    const temporizador = setTimeout(() => {
      pendientes.delete(id);
      ultimaSinRespuesta = { firma, id };
      resolver({ ok: false, motivo: "CT.Generador.Error.SinRespuesta" });
    }, ESPERA_MS);
    pendientes.set(id, { resolver, temporizador });
    game.socket.emit(EVENTO, { accion: "crearPj", id, datos }, { recipients: [dj.id] });
  });
}

let ultimaSinRespuesta = null;

export function activarSocketGenerador() {
  game.socket.on(EVENTO, alRecibir);
}
