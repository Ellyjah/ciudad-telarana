/**
 * Ciudad Telaraña: hoja del PJ (CT-21). ApplicationV2 con pestañas nativas de V13, sin jQuery.
 * Sale en blanco (D22). Los máximos de Vida y Voluntad son derivados: se muestran cuando personaje.mjs los calcule (CT-16, CT-23).
 */
import { ATRIBUTOS } from "../data/claves.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/pj";

export class PjSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-pj"],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true }
  };

  static PARTS = {
    cabecera: { template: `${RUTA}/cabecera.hbs` },
    pestanas: { template: "templates/generic/tab-navigation.hbs" },
    principal: { template: `${RUTA}/principal.hbs`, scrollable: [""] },
    equipo: { template: `${RUTA}/equipo.hbs`, scrollable: [""] },
    descripcion: { template: `${RUTA}/descripcion.hbs`, scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [{ id: "principal" }, { id: "equipo" }, { id: "descripcion" }],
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
      // Derivados: los rellena personaje.derivados (CT-16); hasta entonces, vacíos.
      vidaMax: system.vida.max ?? null,
      voluntadMax: system.voluntad.max ?? null,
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
}
