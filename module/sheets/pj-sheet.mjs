/**
 * Ciudad Telaraña: hoja del PJ (CT-21). ApplicationV2 con pestañas nativas de V13, sin jQuery.
 * CT-22: pestaña de habilidades (atributo cambiable, nivel, total y especialidades).
 * Sale en blanco (D22). Los máximos de Vida y Voluntad son derivados: se muestran cuando personaje.mjs los calcule (CT-16, CT-23).
 */
import { ATRIBUTOS, HABILIDADES, PODERES } from "../data/claves.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/pj";

export class PjSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-pj"],
    position: { width: 640, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: { quitarEspecialidad: PjSheet.#quitarEspecialidad }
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
        const valorAtributo = system.atributos[datos.atributo].valor;
        const esCiencia = clave === "cienciaTorcida";
        return {
          clave,
          etiqueta: CONFIG.CT.habilidades[clave].etiqueta,
          atributo: datos.atributo,
          habitual: datos.atributo === base.atributo ? null : CONFIG.CT.atributos[base.atributo].etiqueta,
          nivel: datos.nivel,
          // Provisional: atributo + nivel. En CT-23 se tomará de personaje.derivados (CT-16).
          total: valorAtributo == null ? null : valorAtributo + datos.nivel,
          conEspecialidades: base.especialidades,
          esCiencia,
          especialidades: datos.especialidades.map((valor, indice) => ({
            indice, etiqueta: esCiencia && CONFIG.CT.poderes[valor] ? game.i18n.localize(CONFIG.CT.poderes[valor].etiqueta) : valor
          })),
          poderesLibres: esCiencia
            ? PODERES.filter((p) => !datos.especialidades.includes(p)).map((p) => ({ clave: p, etiqueta: CONFIG.CT.poderes[p].etiqueta }))
            : []
        };
      }),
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

  static #quitarEspecialidad(event, target) {
    const { clave, indice } = target.dataset;
    const lista = this.actor.system.habilidades[clave].especialidades.filter((_, i) => i !== Number(indice));
    return this.actor.update({ [`system.habilidades.${clave}.especialidades`]: lista });
  }
}
