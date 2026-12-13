/** Ciudad Telaraña. Hojas de los siete tipos de ítem (CT-42). */
import { restaurarFormulaInvalida } from "./formulas.mjs";
import { CT } from "../config.mjs";
import {
  ATRIBUTOS, CATEGORIAS_ARMA, ESTADOS_NUDO, FORMAS, HABILIDADES, HABILIDADES_ARMA, PODERES,
  RECUPERACIONES, TIPOS_DIFICULTAD_PODER, TIPOS_NUDO, VIRTUDES,
} from "../data/claves.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/item";
import { puedeQuemar, quemarNudo } from "../tiradas/nudos.mjs";

export const TIPOS_ITEM_CT = ["habilidad", "virtud", "arma", "equipo", "poder", "ritual", "nudo", "capacidad"];

function opciones(claves, etiquetas) {
  return Object.fromEntries(claves.map(clave => [clave, etiquetas[clave].etiqueta]));
}

function opcionesPropias(claves, grupo) {
  return Object.fromEntries(claves.map(clave => [clave, `CT.HojaItem.${grupo}.${clave}`]));
}

const opcionesArma = Object.fromEntries(CT.tablas.armas.filas.map(({ clave, etiqueta }) => [clave, { etiqueta }]));
const opcionesEstado = Object.fromEntries(CT.tablas.curioseo.filas.map(({ clave, etiqueta }) => [clave, { etiqueta }]));

async function enlaceVisible(uuid, tipo) {
  if (!uuid) return null;
  const documento = await foundry.utils.fromUuid(uuid).catch(() => null);
  if (documento?.documentName !== tipo || !documento.testUserPermission(game.user, "LIMITED")) return null;
  return { uuid: documento.uuid, nombre: documento.name };
}

export class CTItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-item"],
    position: { width: 520, height: 560 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { quitarEspecialidad: CTItemSheet.#quitarEspecialidad, quemarNudo: CTItemSheet.#quemarNudo },
  };

  static PARTS = {
    cabecera: { template: `${RUTA}/cabecera.hbs` },
    ...Object.fromEntries(TIPOS_ITEM_CT.map(tipo => [tipo, {
      template: `${RUTA}/${tipo}.hbs`, scrollable: [""],
    }])),
  };

  _configureRenderParts(options) {
    const partes = super._configureRenderParts(options);
    const tipo = this.item.type;
    return { cabecera: partes.cabecera, [tipo]: partes[tipo] };
  }

  async _prepareContext(options) {
    const contexto = await super._prepareContext(options);
    const item = this.item;
    const system = item.system;
    const enriquecer = html => foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", {
      secrets: item.isOwner, relativeTo: item, rollData: this.actor?.getRollData() ?? {},
    });
    const { peligroUuid, ...datosPublicos } = item.type === "nudo" ? system.toObject() : {};

    Object.assign(contexto, {
      nombre: item.name, imagen: item.img, tipoEtiqueta: `TYPES.Item.${item.type}`,
      system: item.type === "nudo" ? datosPublicos : system,
      enriquecido: {},
    });
    if ("descripcion" in system) contexto.enriquecido.descripcion = await enriquecer(system.descripcion);
    if ("ritual" in system) contexto.enriquecido.ritual = await enriquecer(system.ritual);
    if ("efecto" in system) contexto.enriquecido.efecto = await enriquecer(system.efecto);

    switch (item.type) {
      case "habilidad":
        contexto.atributos = opciones(ATRIBUTOS, CT.atributos);
        break;
      case "virtud":
        contexto.virtudes = opciones(VIRTUDES, CT.virtudes);
        contexto.habilidades = opciones(Object.keys(HABILIDADES), CT.habilidades);
        contexto.esVirtuoso = !system.negativa && system.clave === "virtuoso";
        break;
      case "arma":
        contexto.categorias = opciones(CATEGORIAS_ARMA, opcionesArma);
        contexto.habilidades = opciones(HABILIDADES_ARMA, CT.habilidades);
        contexto.formulaCategoria = CT.tablas.armas.filas.find(({ clave }) => clave === system.categoria)?.formula ?? "";
        break;
      case "poder":
        contexto.poderes = opciones(PODERES, CT.poderes);
        contexto.dificultades = opcionesPropias(TIPOS_DIFICULTAD_PODER, "Dificultad");
        contexto.recuperaciones = opcionesPropias(RECUPERACIONES, "Recuperacion");
        contexto.dificultadNumerica = system.dificultad.tipo === "numero";
        contexto.tieneReflejoAjeno = contexto.dificultadNumerica && system.poder === "transformacion";
        break;
      case "ritual":
        contexto.formas = opciones(FORMAS, CT.formasCienciaOscura);
        break;
      case "nudo":
        contexto.estados = opciones(ESTADOS_NUDO, opcionesEstado);
        contexto.tiposNudo = opcionesPropias(TIPOS_NUDO, "TipoNudo");
        contexto.creador = await enlaceVisible(system.creadoPor, "Actor");
        // CT-60: desplegables en vez de escribir UUID. Los PJ que el usuario puede ver; los diarios, solo para la DJ.
        contexto.pjs = game.actors.filter((a) => a.type === "pj" && a.visible).map((a) => ({ uuid: a.uuid, nombre: a.name }));
        contexto.puedeQuemar = puedeQuemar(item); // CT-36
        if (game.user.isGM) {
          contexto.peligro = { uuid: peligroUuid, enlace: await enlaceVisible(peligroUuid, "JournalEntry"),
            diarios: game.journal.map((j) => ({ uuid: j.uuid, nombre: j.name })) };
        }
        break;
    }

    return contexto;
  }

  _processFormData(event, form, formData) {
    const datos = super._processFormData(event, form, formData);
    const system = datos.system;
    if (!system) return datos;

    switch (this.item.type) {
      case "arma":
        if (typeof system.formula === "string") system.formula = system.formula.trim() || null;
        break;
      case "virtud": {
        const negativa = system.negativa ?? this.item.system.negativa;
        const clave = Object.hasOwn(system, "clave") ? system.clave || null : this.item.system.clave;
        if (negativa) system.clave = null;
        else if (Object.hasOwn(system, "clave")) system.clave = clave;
        if (negativa || clave !== "virtuoso") system.habilidadElegida = null;
        else if (system.habilidadElegida === "") system.habilidadElegida = null;
        if (!negativa && this.item.system.negativa && this.actor?.type === "pj" &&
            this.actor.items.some(item => item.id !== this.item.id && item.type === "virtud" && !item.system.negativa)) {
          throw new Error(game.i18n.localize("CT.Avisos.SoloUnaVirtud"));
        }
        break;
      }
      case "poder":
        if (system.dificultad?.valor === "") system.dificultad.valor = null;
        if (system.dificultad?.valorAjeno === "") system.dificultad.valorAjeno = null;
        break;
      case "nudo":
        if (system.creadoPor === "") system.creadoPor = null;
        if (!game.user.isGM) delete system.peligroUuid;
        else if (system.peligroUuid === "") system.peligroUuid = null;
        break;
    }
    return datos;
  }

  async _onFirstRender(contexto, opciones) {
    await super._onFirstRender(contexto, opciones);
    this.element.addEventListener("keydown", evento => {
      if (evento.isComposing) return;
      const campo = evento.target;
      if (evento.key === "Enter" && campo.matches?.("[data-nueva-especialidad]")) {
        evento.preventDefault();
        campo.dispatchEvent(new Event("change", { bubbles: true }));
      } else if ((evento.key === "Enter" || evento.key === " ") && campo.matches?.('img[data-action="editImage"]')) {
        evento.preventDefault();
        if (this.isEditable) campo.click();
      }
    });
  }

  async _onChangeForm(formConfig, event) {
    if (this.item.type === "arma" && restaurarFormulaInvalida(event, this.item, {
      "system.formula": "CT.HojaItem.Formula",
    })) return;
    const campo = event.target;
    if (!campo.matches?.("[data-nueva-especialidad]")) return super._onChangeForm(formConfig, event);

    const valor = campo.value.trim();
    if (!valor) return;
    try {
      await this.#editarEspecialidades(lista => lista.includes(valor) ? lista : [...lista, valor]);
      campo.value = "";
    } catch (error) {
      console.error(error);
      ui.notifications.error("CT.HojaItem.ErrorGuardarEspecialidades", { localize: true });
    }
  }

  #colaEspecialidades = Promise.resolve();

  #editarEspecialidades(editar) {
    const cambio = this.#colaEspecialidades.then(() => {
      if (!this.isEditable || this.item.type !== "habilidad" || !this.item.system.conEspecialidades) return;
      const lista = this.item.system.especialidades;
      const nueva = editar(lista);
      if (nueva !== lista) return this.item.update({ "system.especialidades": nueva });
    });
    // Un fallo se notifica en la acción que lo produjo. Las ediciones siguientes pueden continuar.
    this.#colaEspecialidades = cambio.catch(() => {});
    return cambio;
  }

  static async #quitarEspecialidad(_event, target) {
    const { especialidad } = target.dataset;
    try {
      await this.#editarEspecialidades(lista => lista.includes(especialidad)
        ? lista.filter(valor => valor !== especialidad)
        : lista);
    } catch (error) {
      console.error(error);
      ui.notifications.error("CT.HojaItem.ErrorGuardarEspecialidades", { localize: true });
    }
  }

  /** CT-36: quemar el Nudo (solo la DJ, en una Crisálida). */
  static #quemarNudo() {
    return quemarNudo(this.item);
  }
}
