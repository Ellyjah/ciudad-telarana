/** Ciudad Telaraña: ventana del gestor de conflicto (CT-52). Se redibuja cuando cambia el Combat o la salud de un participante. */
import { actuar, cerrarRonda, estadoDe, nombresDe, registrarSacrificio, saludes, sinSecundario, tirarIniciativa, turnoActual } from "./gestor.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const abiertas = new Map();

export class VentanaConflicto extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-conflicto"],
    position: { width: 520, height: "auto" },
    window: { title: "CT.Conflicto.Titulo", icon: "fa-solid fa-swords", resizable: true },
    actions: {
      iniciativa: VentanaConflicto.#iniciativa, actuar: VentanaConflicto.#actuar, cerrarRonda: VentanaConflicto.#cerrarRonda,
      sacrificio: VentanaConflicto.#sacrificio, terminar: VentanaConflicto.#terminar
    }
  };

  static PARTS = { cuerpo: { template: "systems/ciudad-telarana/templates/conflicto/ventana.hbs" } };

  /** Abre (o trae al frente) la ventana de un combate con conflicto. */
  static abrir(combat) {
    const ventana = abiertas.get(combat.id) ?? new VentanaConflicto({ id: `ct-conflicto-${combat.id}` });
    ventana.combat = combat;
    abiertas.set(combat.id, ventana);
    return ventana.render({ force: true });
  }

  /** Redibuja las ventanas abiertas (ganchos updateCombat y updateActor). Con un actor, solo las de los conflictos en que participa (H19). */
  static refrescar(actor) {
    for (const [id, v] of abiertas) {
      v.combat = game.combats.get(id);
      if (!v.combat) { v.close(); abiertas.delete(id); continue; }
      if (actor && !estadoDe(v.combat)?.bandos.some((b) => b.participantes.includes(actor.uuid))) continue;
      if (v.rendered) v.render();
    }
  }

  async close(opciones) {
    abiertas.delete(this.combat?.id);
    return super.close(opciones);
  }

  async _prepareContext() {
    const estado = estadoDe(this.combat);
    const nombres = nombresDe(this.combat);
    // D26: la DJ ve el nombre real de los ocultos; los jugadores, el alias
    if (game.user.isGM) for (const u of this.combat.flags["ciudad-telarana"]?.ocultos ?? []) nombres[u] = `${fromUuidSync(u)?.name ?? nombres[u]} (${nombres[u]})`;
    const oculto = (a) => !game.user.isGM && !!a.resultadoTirada?.privada;
    const salud = saludes(estado);
    const turno = turnoActual(estado, salud);
    const ronda = estado.rondas.at(-1);
    const actor = turno && fromUuidSync(turno);
    const caido = (u) => { const s = salud[u]; return !!s && ((s.vida != null && s.vida <= 0) || (s.voluntad != null && s.voluntad <= 0)); };
    const bandos = Object.fromEntries(estado.bandos.map((b) => [b.id, b.nombre]));
    const tipo = CONFIG.CT.tablas.tipoRival.filas.find((f) => f.clave === estado.tipoRival);
    return {
      estado, esDJ: game.user.isGM,
      tipoRival: estado.curioseo ? game.i18n.format("CT.Conflicto.CurioseoCabecera", { nudo: bandos.nudo ?? "", estado: game.i18n.localize(`CT.EstadoNudo.${estado.curioseo.estadoInicial}`),
        dificultad: CONFIG.CT.tablas.curioseo.filas.find((f) => f.clave === estado.curioseo.estadoInicial)?.dificultad }) : tipo?.etiqueta,
      bandos: estado.bandos.map((b) => ({ ...b, victorias: estado.victorias[b.id], participantes: b.participantes.map((u) => ({ nombre: nombres[u], caido: caido(u) })) })),
      iniciativa: ronda.iniciativa.map((e) => ({ nombre: nombres[e.actorUuid], total: ronda.iniciativaPrivada ? "?" : e.total, turno: e.actorUuid === turno, actuado: ronda.acciones.some((a) => a.actorUuid === e.actorUuid), caido: caido(e.actorUuid) })),
      acciones: ronda.acciones.map((a) => ({ nombre: nombres[a.actorUuid] ?? bandos[a.bando], tipo: `CT.Conflicto.Accion.${a.tipoAccion}`, objetivo: nombres[a.objetivo] ?? null, impacto: oculto(a) ? "?" : a.impacto, exito: a.resultadoTirada?.exito })),
      impactoRonda: estado.bandos.map((b) => { const suyas = ronda.acciones.filter((a) => a.bando === b.id);
        return { nombre: b.nombre, total: suyas.some(oculto) ? "?" : suyas.reduce((s, a) => s + a.impacto, 0) }; }),
      sinIniciativa: !ronda.iniciativa.length, puedeCerrar: ronda.iniciativa.length > 0 || ronda.acciones.length > 0, // con un sacrificio no hace falta iniciativa
      puedeActuar: !!actor && (actor.isOwner || game.user.isGM), turno: turno && nombres[turno],
      ganador: bandos[estado.ganador], secundario: sinSecundario(estado) ? null : bandos[estado.ganadorSecundario] ?? null
    };
  }

  static #iniciativa() { return tirarIniciativa(this.combat); }
  static #actuar() { return actuar(this.combat); }
  static #cerrarRonda() { return cerrarRonda(this.combat); }
  static #sacrificio() { return registrarSacrificio(this.combat); }
  static async #terminar() {
    if (game.user.isGM && await foundry.applications.api.DialogV2.confirm({ window: { title: "CT.Conflicto.Terminar" }, yes: { label: "CT.Si" }, no: { label: "CT.No" }, content: `<p>${game.i18n.localize("CT.Conflicto.TerminarPregunta")}</p>` })) return this.combat.delete();
  }
}
