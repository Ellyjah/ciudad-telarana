/**
 * Ciudad Telaraña: hoja del PJ (CT-21). ApplicationV2 con pestañas nativas de V13, sin jQuery.
 * CT-22: pestaña de habilidades (atributo cambiable, nivel, total y especialidades).
 * CT-23: derivados (personaje.derivados, en PjData.prepareDerivedData), virtud y trastornos, experiencia.
 * Sale en blanco (D22): con un atributo vacío, lo que depende de él se muestra como «—».
 */
import { ATRIBUTOS, HABILIDADES, PODERES } from "../data/claves.mjs";
import { costeSubida } from "../rules/personaje.mjs";
import { dificultadHemorragia } from "../rules/salud.mjs";
import { dialogoAccion } from "../tiradas/accion.mjs";
import { dialogoHorror } from "../tiradas/horror.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/pj";

export class PjSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-pj"],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      quitarEspecialidad: PjSheet.#quitarEspecialidad,
      subirHabilidad: PjSheet.#subirHabilidad,
      crearVirtud: PjSheet.#crearVirtud,
      abrirItem: PjSheet.#abrirItem,
      borrarItem: PjSheet.#borrarItem,
      tirarHabilidad: PjSheet.#tirarHabilidad,
      cortarHemorragia: PjSheet.#cortarHemorragia,
      tirarHorror: PjSheet.#tirarHorror
    }
  };

  static PARTS = {
    cabecera: { template: `${RUTA}/cabecera.hbs` },
    pestanas: { template: "templates/generic/tab-navigation.hbs" },
    principal: { template: `${RUTA}/principal.hbs`, scrollable: [""] },
    habilidades: { template: `${RUTA}/habilidades.hbs`, scrollable: [""] },
    equipo: { template: `${RUTA}/equipo.hbs`, scrollable: [""] },
    descripcion: { template: `${RUTA}/descripcion.hbs`, scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [{ id: "principal" }, { id: "habilidades" }, { id: "equipo" }, { id: "descripcion" }],
      initial: "principal",
      labelPrefix: "CT.Hoja.Pestana"
    }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const system = actor.system;
    const enriquecer = (html) => foundry.applications.ux.TextEditor.implementation.enrichHTML(html, {
      secrets: actor.isOwner, relativeTo: actor, rollData: actor.getRollData()
    });
    const virtud = actor.items.find((i) => i.type === "virtud" && !i.system.negativa) ?? null;
    return Object.assign(context, {
      actor,
      system,
      fields: system.schema.fields,
      editable: this.isEditable,
      atributos: ATRIBUTOS.map((clave) => ({
        clave,
        etiqueta: CONFIG.CT.atributos[clave].etiqueta,
        abreviatura: CONFIG.CT.atributos[clave].abreviatura,
        valor: system.atributos[clave].valor
      })),
      opcionesAtributo: ATRIBUTOS.map((clave) => ({ clave, etiqueta: CONFIG.CT.atributos[clave].etiqueta })),
      habilidades: Object.entries(HABILIDADES).map(([clave, base]) => {
        const datos = system.habilidades[clave];
        const esCiencia = clave === "cienciaTorcida";
        const coste = costeSubida(datos.nivel);
        const limitado = game.settings.get("ciudad-telarana", "maximoHabilidad") === "puntuacion" ? datos.puntuacion : datos.nivel;
        const enLimite = (limitado ?? datos.nivel) >= CONFIG.CT.experiencia.habilidad.limite;
        return {
          clave,
          etiqueta: CONFIG.CT.habilidades[clave].etiqueta,
          atributo: datos.atributo,
          habitual: datos.atributo === base.atributo ? null : CONFIG.CT.atributos[base.atributo].etiqueta,
          nivel: datos.nivel,
          total: datos.puntuacion,
          coste,
          puedeSubir: !enLimite && system.experiencia >= coste,
          motivoSubir: enLimite ? "CT.Hoja.EnLimite" : "CT.Hoja.SubirHabilidad",
          conEspecialidades: base.especialidades,
          permitidas: system.especialidadesPermitidas[clave],
          esCiencia,
          especialidades: datos.especialidades.map((valor, indice) => ({
            indice, etiqueta: esCiencia && CONFIG.CT.poderes[valor] ? game.i18n.localize(CONFIG.CT.poderes[valor].etiqueta) : valor
          })),
          poderesLibres: esCiencia
            ? PODERES.filter((p) => !datos.especialidades.includes(p)).map((p) => ({ clave: p, etiqueta: CONFIG.CT.poderes[p].etiqueta }))
            : []
        };
      }),
      vidaMax: system.vida.max,
      voluntadMax: system.voluntad.max,
      derivados: ["defensaFisica", "defensaMental", "iniciativa"].map((clave) => ({ clave, valor: system[clave] })),
      estadoVida: system.estadoVida === "normal" ? null : `CT.Hoja.EstadoVida.${system.estadoVida}`,
      avisos: system.avisos.map(({ clave, datos }) => game.i18n.format(clave, Object.fromEntries(
        Object.entries(datos).map(([k, v]) => [k, typeof v === "string" ? game.i18n.localize(v) : v])))),
      virtud,
      // La lista muestra la virtud elegida; sin elegir, el nombre del ítem.
      nombreVirtud: virtud?.system.clave ? game.i18n.localize(CONFIG.CT.virtudes[virtud.system.clave].etiqueta) : virtud?.name,
      trastornos: actor.items.filter((i) => i.type === "virtud" && i.system.negativa),
      esDJ: game.user.isGM,
      dificultadHemorragia: dificultadHemorragia(system.salud.heridaMayor),
      enriquecido: {
        descripcion: await enriquecer(system.descripcion),
        equipoPersonal: await enriquecer(system.equipoPersonal)
      }
    });
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (partId in context.tabs) context.tab = context.tabs[partId];
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    // El campo para añadir especialidades no tiene name: no entra en el formulario, se trata aquí.
    for (const campo of this.element.querySelectorAll("[data-nueva-especialidad]")) {
      campo.addEventListener("change", (event) => {
        event.stopPropagation();
        const valor = campo.value.trim();
        if (valor) this.#anadirEspecialidad(campo.dataset.nuevaEspecialidad, valor);
      });
    }
  }

  #anadirEspecialidad(clave, valor) {
    const lista = this.actor.system.habilidades[clave].especialidades;
    if (lista.includes(valor)) return this.render();
    return this.actor.update({ [`system.habilidades.${clave}.especialidades`]: [...lista, valor] });
  }

  /** CT-31: tirada de acción de una habilidad. */
  static #tirarHabilidad(event, target) {
    return dialogoAccion(this.actor, target.dataset.clave);
  }

  /** Tirada de Horror (CT-35): solo la DJ. */
  static #tirarHorror() {
    return dialogoHorror(this.actor);
  }

  /**
   * Cortar la hemorragia (R-IM-08, p. 87): tira Salud quien cura, el PJ del usuario si lo tiene (y no es el herido);
   * si no, el propio herido. Dificultad 10 + la Vida perdida en la herida más grave.
   */
  static #cortarHemorragia() {
    const propio = game.user.character;
    const quienCura = propio?.type === "pj" && propio !== this.actor ? propio : this.actor;
    return dialogoAccion(quienCura, "salud", { dificultad: dificultadHemorragia(this.actor.system.salud.heridaMayor), hemorragiaDe: this.actor });
  }

  /** Subir una habilidad con experiencia personal: cuesta el nivel nuevo (R-EX-02, p. 102). */
  static async #subirHabilidad(event, target) {
    const { clave } = target.dataset;
    const { nivel } = this.actor.system.habilidades[clave];
    const coste = costeSubida(nivel);
    if (this.actor.system.experiencia < coste) return;
    const confirmado = await foundry.applications.api.DialogV2.confirm({
      window: { title: "CT.Hoja.SubirHabilidad" },
      content: `<p>${game.i18n.format("CT.Hoja.ConfirmarSubida", {
        habilidad: game.i18n.localize(CONFIG.CT.habilidades[clave].etiqueta), nivel: nivel + 1, coste })}</p>`
    });
    if (!confirmado) return;
    return this.actor.update({
      [`system.habilidades.${clave}.nivel`]: nivel + 1,
      "system.experiencia": this.actor.system.experiencia - coste
    });
  }

  /** Crea una virtud (en blanco, para elegirla en su hoja) o un trastorno (D7) y abre su hoja. */
  static async #crearVirtud(event, target) {
    const negativa = target.dataset.negativa === "true";
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{
      type: "virtud", name: game.i18n.localize(negativa ? "CT.Hoja.NuevoTrastorno" : "CT.Hoja.NuevaVirtud"), system: { negativa }
    }]);
    item?.sheet.render(true);
  }

  static #abrirItem(event, target) {
    this.actor.items.get(target.closest("[data-item-id]").dataset.itemId)?.sheet.render(true);
  }

  /** Borrar un trastorno no baja el contador (D7). */
  static #borrarItem(event, target) {
    return this.actor.items.get(target.closest("[data-item-id]").dataset.itemId)?.deleteDialog();
  }

  static #quitarEspecialidad(event, target) {
    const { clave, indice } = target.dataset;
    const lista = this.actor.system.habilidades[clave].especialidades.filter((_, i) => i !== Number(indice));
    return this.actor.update({ [`system.habilidades.${clave}.especialidades`]: lista });
  }
}
