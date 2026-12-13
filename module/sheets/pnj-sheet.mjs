/** Ciudad Telaraña. Hoja editable de PNJ (CT-41). */
import { restaurarFormulaInvalida } from "./formulas.mjs";
import { CT } from "../config.mjs";
import { FORMAS, HABILIDADES, ITEMS_PERMITIDOS } from "../data/claves.mjs";
import { estadoVida } from "../rules/salud.mjs";
import { dialogoAccionPnj } from "../tiradas/accion.mjs";
import { horrorDesdePnj } from "../tiradas/horror.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/pnj";
const PESTANAS = ["principal", "habilidades", "rasgos", "items", "notas"];
const etiquetas = catalogo => Object.fromEntries(Object.entries(catalogo).map(([clave, fila]) => [clave, fila.etiqueta]));
const categorias = etiquetas(CT.categoriasPnj);
const habilidades = etiquetas(CT.habilidades);
const tiposRival = Object.fromEntries(CT.tablas.tipoRival.filas.map(({ clave, etiqueta }) => [clave, etiqueta]));

export class PnjSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-pnj"],
    position: { width: 640, height: 680 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      anadirHabilidad: PnjSheet.#anadirHabilidad,
      quitarHabilidad: PnjSheet.#quitarHabilidad,
      abrirItem: PnjSheet.#abrirItem,
      borrarItem: PnjSheet.#borrarItem,
      tirarHabilidad: PnjSheet.#tirarHabilidad,
      provocarHorror: PnjSheet.#provocarHorror,
      nuevaCapacidad: PnjSheet.#nuevaCapacidad,
      tirarCapacidad: PnjSheet.#tirarCapacidad,
    },
  };

  static PARTS = {
    cabecera: { template: `${RUTA}/cabecera.hbs` },
    pestanas: { template: "templates/generic/tab-navigation.hbs" },
    ...Object.fromEntries(PESTANAS.map(id => [id, { template: `${RUTA}/${id}.hbs`, scrollable: [""] }])),
  };

  static TABS = {
    primary: { tabs: PESTANAS.map(id => ({ id })), initial: "principal", labelPrefix: "CT.HojaPnj.Pestana" },
  };

  async _prepareContext(opciones) {
    const contexto = await super._prepareContext(opciones);
    const actor = this.actor;
    const system = actor.system;
    const tipoDeducido = CT.categoriasPnj[system.categoria].tipoRival;
    const formasActivas = new Set(system.formasCienciaOscura);
    const enriquecer = html => foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", {
      secrets: actor.isOwner, relativeTo: actor, rollData: actor.getRollData(),
    });

    return Object.assign(contexto, {
      actor, system, categorias, habilidades, tiposRival,
      rivalPorCategoria: game.i18n.format("CT.HojaPnj.SegunCategoria", {
        tipo: game.i18n.localize(tiposRival[tipoDeducido]),
      }),
      recursos: [
        { clave: "vida", etiqueta: "CT.Hoja.Vida", valor: system.vida.valor, max: system.vida.max },
        { clave: "voluntad", etiqueta: "CT.Hoja.Voluntad", valor: system.voluntad.valor, max: system.voluntad.max },
      ],
      esDJ: game.user.isGM,
      inhabilitado: estadoVida(system.vida.valor, null) === "inhabilitado",
      usaProgresion: (system.tipoRival ?? tipoDeducido) === "humanos",
      filasHabilidad: system.habilidades.map(({ clave, nombre, puntuacion }, indice) => ({
        clave, nombre, puntuacion, indice, personalizada: clave == null,
      })),
      formas: FORMAS.map(clave => ({
        clave, etiqueta: CT.formasCienciaOscura[clave].etiqueta, activa: formasActivas.has(clave),
      })),
      capacidades: await Promise.all(actor.items.filter(item => item.type === "capacidad")
        .sort((a, b) => a.sort - b.sort)
        .map(async item => ({ id: item.id, nombre: item.name, valor: item.system.valor,
          abierta: this.#capacidadesAbiertas.has(item.id), descripcion: await enriquecer(item.system.descripcion) }))),
      items: actor.items.filter(item => item.type !== "capacidad" && ITEMS_PERMITIDOS.pnj.includes(item.type))
        .sort((a, b) => a.sort - b.sort)
        .map(({ id, name, img, type }) => ({ id, nombre: name, imagen: img, tipo: `TYPES.Item.${type}` })),
      enriquecido: {
        ataqueEspecial: await enriquecer(system.ataqueEspecial),
        notas: await enriquecer(system.notas),
      },
    });
  }

  /** Las notas del PNJ son de la DJ: un jugador observador no ve la pestaña. */
  _configureRenderParts(opciones) {
    const partes = super._configureRenderParts(opciones);
    if (!game.user.isGM) delete partes.notas;
    return partes;
  }

  _getTabsConfig(grupo) {
    const config = super._getTabsConfig(grupo);
    if (!config || game.user.isGM) return config;
    return { ...config, tabs: config.tabs.filter(({ id }) => id !== "notas") };
  }

  async _preparePartContext(id, contexto, opciones) {
    const parte = await super._preparePartContext(id, contexto, opciones);
    if (id in parte.tabs) parte.tab = parte.tabs[id];
    return parte;
  }

  async _onFirstRender(contexto, opciones) {
    await super._onFirstRender(contexto, opciones);
    this.element.addEventListener("keydown", evento => {
      if (evento.isComposing || (evento.key !== "Enter" && evento.key !== " ")) return;
      if (!evento.target.matches?.('img[data-action="editImage"]')) return;
      evento.preventDefault();
      if (this.isEditable) evento.target.click();
    });
    // Capacidades: clic derecho despliega u oculta la descripción; Intro o espacio sobre la línea, tira.
    this.element.addEventListener("contextmenu", evento => {
      const linea = evento.target.closest?.(".ct-pnj-capacidad-tirar");
      if (!linea) return;
      evento.preventDefault();
      const elemento = linea.closest("[data-item-id]");
      const id = elemento.dataset.itemId;
      if (this.#capacidadesAbiertas.has(id)) this.#capacidadesAbiertas.delete(id); else this.#capacidadesAbiertas.add(id);
      elemento.classList.toggle("abierta", this.#capacidadesAbiertas.has(id));
      elemento.querySelector(".ct-pnj-capacidad-descripcion").hidden = !this.#capacidadesAbiertas.has(id);
    });
    this.element.addEventListener("keydown", evento => {
      if ((evento.key === "Enter" || evento.key === " ") && evento.target.matches?.(".ct-pnj-capacidad-tirar")) {
        evento.preventDefault();
        evento.target.click();
      }
    });
  }

  #capacidadesAbiertas = new Set();

  _onChangeForm(configuracion, evento) {
    if (restaurarFormulaInvalida(evento, this.actor, {
      "system.impactoAtaque": "CT.HojaPnj.ImpactoAtaque",
      "system.horror.impacto": "CT.HojaPnj.ImpactoHorror",
    })) return;
    return super._onChangeForm(configuracion, evento);
  }

  _processFormData(evento, formulario, formData) {
    const datos = super._processFormData(evento, formulario, formData);
    const system = datos.system;
    if (!system) return datos;

    if (system.tipoRival === "") system.tipoRival = null;
    if (typeof system.impactoAtaque === "string") system.impactoAtaque = system.impactoAtaque.trim() || null;
    if (typeof system.horror?.impacto === "string") system.horror.impacto = system.horror.impacto.trim() || null;

    // Foundry recopila las casillas con el mismo name como una lista de claves y valores nulos.
    if (Object.hasOwn(system, "formasCienciaOscura")) {
      const formas = [system.formasCienciaOscura].flat();
      system.formasCienciaOscura = formas.filter(clave => clave != null && clave !== "");
    }

    if (evento?.type === "change" && !evento.target?.name?.startsWith("system.habilidades.")) {
      delete system.habilidades;
    } else if (system.habilidades) {
      const cambios = system.habilidades;
      system.habilidades = this.actor.system.habilidades.map((original, indice) => {
        const fila = cambios[indice] ?? {};
        return {
          clave: Object.hasOwn(fila, "clave") ? fila.clave || null : original.clave,
          nombre: fila.nombre ?? original.nombre,
          puntuacion: Object.hasOwn(fila, "puntuacion") ? fila.puntuacion : original.puntuacion,
        };
      });
    }
    return datos;
  }

  #colaActualizaciones = Promise.resolve();
  #editandoFilas = false;

  #encolarActualizacion(actualizar) {
    const siguiente = this.#colaActualizaciones.then(actualizar);
    this.#colaActualizaciones = siguiente.catch(() => {});
    return siguiente;
  }

  _processSubmitData(evento, formulario, datos, opciones) {
    return this.#encolarActualizacion(() => super._processSubmitData(evento, formulario, datos, opciones));
  }

  async #editarHabilidades(editar) {
    if (!this.isEditable || this.#editandoFilas) return;
    this.#editandoFilas = true;
    try {
      await this.#encolarActualizacion(() => {
        const actuales = this.actor.system.habilidades;
        const nuevas = editar(actuales);
        if (nuevas !== actuales) return this.actor.update({ "system.habilidades": nuevas });
      });
    } finally {
      this.#editandoFilas = false;
    }
  }

  static #anadirHabilidad() {
    return this.#editarHabilidades(filas => [...filas, { clave: null, nombre: "", puntuacion: 0 }]);
  }

  static #quitarHabilidad(_evento, objetivo) {
    const indice = Number(objetivo.dataset.indice);
    return this.#editarHabilidades(filas => Number.isInteger(indice) && indice >= 0 && indice < filas.length
      ? filas.filter((_, actual) => actual !== indice)
      : filas);
  }

  static #tirarHabilidad(_evento, objetivo) {
    return dialogoAccionPnj(this.actor, Number(objetivo.dataset.indice));
  }

  static async #nuevaCapacidad() {
    if (!this.isEditable) return;
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{
      name: game.i18n.localize("CT.HojaPnj.NuevaCapacidad"), type: "capacidad", img: "icons/svg/aura.svg",
    }]);
    return item?.sheet?.render({ force: true });
  }

  static #tirarCapacidad(_evento, objetivo) {
    if (!this.isEditable) return;
    return dialogoAccionPnj(this.actor, objetivo.closest("[data-item-id]")?.dataset.itemId);
  }

  static #provocarHorror() {
    return horrorDesdePnj(this.actor);
  }

  static #abrirItem(_evento, objetivo) {
    const item = this.actor.items.get(objetivo.closest("[data-item-id]")?.dataset.itemId);
    return item?.sheet?.render({ force: true });
  }

  static #borrarItem(_evento, objetivo) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(objetivo.closest("[data-item-id]")?.dataset.itemId);
    return item?.deleteDialog();
  }
}
