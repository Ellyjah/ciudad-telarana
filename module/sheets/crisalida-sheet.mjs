/** Hoja de la Crisálida (CT-43). */
import { CT } from "../config.mjs";
import { ESTADOS_NUDO } from "../data/claves.mjs";
import {
  aplicarVagabundo, encolar, gastarExperiencia, iniciarSesion, miembrosDe, puedeMejorar,
  recuperacionSesion, sincronizarPropiedad, vagabundoDe,
} from "../crisalida/gestion.mjs";
import { costeComun } from "../rules/nudos.mjs";
import { puedeQuemar, quemarNudo } from "../tiradas/nudos.mjs";

const { HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/crisalida";
const PESTANAS = ["miembros", "nudos", "mapa"];
const etiqueta = clave => `CT.HojaCrisalida.${clave}`;
const i18n = clave => game.i18n.localize(etiqueta(clave));
const aviso = clave => ui.notifications.warn(etiqueta(clave), { localize: true });

async function dialogo(plantilla, titulo, datos) {
  return DialogV2.prompt({
    window: { title: etiqueta(titulo) },
    content: await foundry.applications.handlebars.renderTemplate(`${RUTA}/${plantilla}.hbs`, datos),
    position: { width: 440 },
    ok: { label: etiqueta("Confirmar"), callback: (_evento, boton) => new foundry.applications.ux.FormDataExtended(boton.form).object },
    rejectClose: false,
  });
}

function mostrarError(error) {
  const clave = error?.message;
  if (typeof clave === "string" && clave.startsWith("CT.HojaCrisalida.Error.") && game.i18n.has(clave)) {
    return ui.notifications.warn(clave, { localize: true });
  }
  console.error(error);
  ui.notifications.error("CT.HojaCrisalida.Error.Operacion", { localize: true });
}

function recurso(dato) {
  return dato.valor == null ? "—" : dato.max == null ? String(dato.valor) : `${dato.valor} / ${dato.max}`;
}

function nudoDesde(hoja, elemento) {
  const nudo = hoja.actor.items.get(elemento.closest("[data-nudo-id]")?.dataset.nudoId);
  return nudo?.type === "nudo" ? nudo : null;
}

function vagabundos(miembros) {
  return miembros.filter(pj => (game.user.isGM || pj.isOwner) && vagabundoDe(pj)?.system.usadaSesion === false);
}

export class CrisalidaSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-crisalida"],
    position: { width: 690, height: 650 },
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: {
      quitarMiembro: CrisalidaSheet.#quitarMiembro,
      abrirNudo: CrisalidaSheet.#abrirNudo,
      crearNudo: CrisalidaSheet.#crearNudo,
      borrarNudo: CrisalidaSheet.#borrarNudo,
      activarNudo: CrisalidaSheet.#activarNudo,
      crearPeligro: CrisalidaSheet.#crearPeligro,
      usarVagabundo: CrisalidaSheet.#usarVagabundo,
      mejorarNudo: CrisalidaSheet.#mejorarNudo,
      crearConExperiencia: CrisalidaSheet.#crearConExperiencia,
      nuevaSesion: CrisalidaSheet.#nuevaSesion,
      quemarNudo: CrisalidaSheet.#quemarNudo,
    },
  };

  static PARTS = {
    cabecera: { template: `${RUTA}/cabecera.hbs` },
    pestanas: { template: "templates/generic/tab-navigation.hbs" },
    ...Object.fromEntries(PESTANAS.map(id => [id, { template: `${RUTA}/${id}.hbs`, scrollable: [""] }])),
  };

  static TABS = {
    primary: { tabs: PESTANAS.map(id => ({ id })), initial: "miembros", labelPrefix: "CT.HojaCrisalida.Pestana" },
  };

  async _prepareContext(opciones) {
    const contexto = await super._prepareContext(opciones);
    const actor = this.actor;
    const esDJ = game.user.isGM;
    const miembros = await miembrosDe(actor);
    const disponibles = vagabundos(miembros);
    const recuentoVirtudes = new Map();
    for (const pj of miembros) {
      for (const virtud of pj.items.filter(item => item.type === "virtud" && !item.system.negativa && item.system.clave)) {
        const clave = virtud.system.clave;
        recuentoVirtudes.set(clave, (recuentoVirtudes.get(clave) ?? 0) + 1);
      }
    }

    const reflejo = { nombre: i18n("Reflejo"), nudos: [] };
    const comunes = { nombre: i18n("Comunes"), nudos: [] };
    const otros = { nombre: i18n("PersonalesSinMiembro"), nudos: [] };
    const personales = new Map(miembros.map(pj => [pj.uuid, {
      nombre: game.i18n.format(etiqueta("Personales"), { nombre: pj.name }), nudos: [],
    }]));
    const items = actor.items.filter(item => item.type === "nudo").sort((a, b) => a.sort - b.sort);
    const nudos = await Promise.all(items.map(async item => {
      const { estado, tipo, creadoPor, pendiente } = item.system;
      const mejorable = puedeMejorar(item);
      const nudo = { id: item.id, nombre: item.name, estado, pendiente, mejorable, vagabundo: mejorable && disponibles.length > 0, quemable: puedeQuemar(item) };
      if (esDJ) {
        const uuid = item.system.peligroUuid;
        const diario = uuid && await foundry.utils.fromUuid(uuid).catch(() => null);
        nudo.peligro = diario?.documentName === "JournalEntry" ? { uuid: diario.uuid, nombre: diario.name } : null;
      }
      return { tipo, creadoPor, nudo };
    }));
    for (const { tipo, creadoPor, nudo } of nudos) {
      const grupo = tipo === "reflejo" ? reflejo : tipo === "personal" ? personales.get(creadoPor) ?? otros : comunes;
      grupo.nudos.push(nudo);
    }

    return Object.assign(contexto, {
      actor, system: actor.system, esDJ,
      miembros: miembros.map(pj => ({
        uuid: pj.uuid, nombre: pj.name, img: pj.img, vida: recurso(pj.system.vida),
        voluntad: recurso(pj.system.voluntad), experiencia: pj.system.experiencia,
        perdida: pj.system.trastornos.perdido, vagabundo: vagabundoDe(pj)?.system.usadaSesion ?? null,
      })),
      virtudesRepetidas: [...recuentoVirtudes].filter(([, cantidad]) => cantidad > 1)
        .map(([clave]) => CT.virtudes[clave].etiqueta),
      grupos: [reflejo, comunes, ...personales.values(), otros].filter(grupo => grupo.nudos.length),
      estados: Object.fromEntries(ESTADOS_NUDO.map(clave => [clave, `CT.EstadoNudo.${clave}`])),
      costeMejorar: costeComun("mejorar"), costeCrear: costeComun("crear"),
      notas: await foundry.applications.ux.TextEditor.implementation.enrichHTML(actor.system.notas, {
        secrets: actor.isOwner, relativeTo: actor,
      }),
    });
  }

  async _preparePartContext(id, contexto, opciones) {
    const parte = await super._preparePartContext(id, contexto, opciones);
    if (id in parte.tabs) parte.tab = parte.tabs[id];
    return parte;
  }

  async _onDropActor(_evento, pj) {
    if (!game.user.isGM) return aviso("Error.SoloDJ");
    if (pj.type !== "pj") return aviso("Error.SoloPJ");
    return encolar(this.actor, async () => {
      const uuids = [...this.actor.system.miembros];
      if (uuids.includes(pj.uuid)) return aviso("Error.MiembroRepetido");
      await sincronizarPropiedad(this.actor, [...uuids, pj.uuid]);
      return pj;
    }).catch(mostrarError);
  }

  _processFormData(evento, formulario, datos) {
    const preparado = super._processFormData(evento, formulario, datos);
    if (preparado.system?.mapa === "") preparado.system.mapa = null;
    return preparado;
  }

  _onChangeForm(configuracion, evento) {
    const campo = evento.target;
    if (!campo.matches?.("[data-estado-nudo]")) return super._onChangeForm(configuracion, evento);
    if (!this.isEditable || !ESTADOS_NUDO.includes(campo.value)) return;
    const nudo = nudoDesde(this, campo);
    const estado = campo.value;
    if (nudo) return encolar(this.actor, () => nudo.update({ "system.estado": estado })).catch(error => {
      campo.value = nudo.system.estado;
      mostrarError(error);
    });
  }

  static async #quitarMiembro(_evento, elemento) {
    if (!game.user.isGM) return;
    const { miembroUuid } = elemento.dataset;
    return encolar(this.actor, async () => {
      const miembros = [...this.actor.system.miembros].filter(uuid => uuid !== miembroUuid);
      await this.actor.update({ "system.miembros": miembros });
      aviso("PropiedadConservada");
    }).catch(mostrarError);
  }

  /** CT-36: quemar el Nudo (solo la DJ). */
  static #quemarNudo(_evento, elemento) {
    const nudo = nudoDesde(this, elemento);
    if (nudo) return quemarNudo(nudo);
  }

  static #abrirNudo(_evento, elemento) {
    return nudoDesde(this, elemento)?.sheet?.render({ force: true });
  }

  static #borrarNudo(_evento, elemento) {
    if (this.isEditable) return nudoDesde(this, elemento)?.deleteDialog();
  }

  static async #crearNudo() {
    if (!this.isEditable) return;
    const [nudo] = await this.actor.createEmbeddedDocuments("Item", [{ type: "nudo", name: i18n("NuevoNudo") }]);
    return nudo?.sheet?.render({ force: true });
  }

  static #activarNudo(_evento, elemento) {
    if (game.user.isGM) return nudoDesde(this, elemento)?.update({ "system.pendiente": false });
  }

  static #crearPeligro(_evento, elemento) {
    if (!game.user.isGM) return;
    const nudo = nudoDesde(this, elemento);
    return encolar(this.actor, async () => {
      if (!nudo || !this.actor.items.has(nudo.id)) return;
      const anterior = nudo.system.peligroUuid;
      if (anterior) {
        const diario = await foundry.utils.fromUuid(anterior).catch(() => null);
        if (diario?.documentName === "JournalEntry") return diario.sheet?.render({ force: true });
      }
      const diario = await JournalEntry.create({
        name: game.i18n.format(etiqueta("NombreDiario"), { nudo: nudo.name }),
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        pages: [{ name: i18n("Peligro"), type: "text" }],
      });
      if (!diario) return aviso("Error.NoCreado");
      try {
        await nudo.update({ "system.peligroUuid": diario.uuid });
        if (nudo.system.peligroUuid !== diario.uuid) throw new Error(etiqueta("Error.DatosCambiaron"));
      } catch (error) {
        await diario.delete();
        throw error;
      }
      return diario.sheet?.render({ force: true });
    }).catch(mostrarError);
  }

  static async #usarVagabundo(_evento, elemento) {
    if (!this.isEditable) return;
    const nudo = nudoDesde(this, elemento);
    const candidatos = vagabundos(await miembrosDe(this.actor));
    if (!puedeMejorar(nudo) || !candidatos.length) return aviso("Error.VagabundoNoDisponible");
    const elegidos = candidatos.map(pj => ({ uuid: pj.uuid, nombre: pj.name }));
    const uuid = elegidos.length === 1 ? elegidos[0].uuid : (await dialogo("vagabundo", "UsarVagabundo", { elegidos }))?.miembro;
    if (uuid) return encolar(this.actor, () => aplicarVagabundo(this.actor, uuid, nudo.id)).catch(mostrarError);
  }

  static #mejorarNudo(_evento, elemento) {
    return this.#experiencia("mejorar", nudoDesde(this, elemento));
  }

  static #crearConExperiencia() {
    return this.#experiencia("crear");
  }

  async #experiencia(accion, nudo) {
    if (!game.user.isGM) return;
    if (accion === "mejorar" && !puedeMejorar(nudo)) return aviso("Error.NudoNoMejorable");
    const miembros = (await miembrosDe(this.actor)).map((pj, indice) => ({
      uuid: pj.uuid, nombre: pj.name, experiencia: pj.system.experiencia, indice,
    }));
    const datos = await dialogo("reparto", "ExperienciaComun", {
      miembros, coste: costeComun(accion), creando: accion === "crear", nudo: nudo?.name,
    });
    if (!datos) return;
    const aportaciones = miembros.map(({ uuid, indice }) => ({ uuid, cantidad: datos[`xp.${indice}`] ?? 0 }));
    return encolar(this.actor, () => gastarExperiencia(this.actor, accion, aportaciones, {
      nudoId: nudo?.id, nombre: datos.nombre,
    })).catch(mostrarError);
  }

  static async #nuevaSesion() {
    if (!game.user.isGM) return;
    const anterior = this.actor.system.sesionActual;
    const miembros = await miembrosDe(this.actor);
    const pendientes = this.actor.items.filter(item => item.type === "nudo" && item.system.pendiente).map(item => item.name);
    const perdidos = miembros.filter(pj => pj.system.trastornos.perdido).map(pj => pj.name);
    const recuperables = miembros.flatMap((pj, indice) => {
      const recuperacion = recuperacionSesion(pj);
      return recuperacion ? [{ indice, uuid: pj.uuid, nombre: pj.name, cantidad: recuperacion.cantidad }] : [];
    });
    const datos = await dialogo("sesion", "NuevaSesion", { numero: anterior + 1, pendientes, perdidos, recuperables });
    if (!datos) return;
    const recuperar = recuperables.filter(({ indice }) => datos[`recuperar.${indice}`]).map(({ uuid }) => uuid);
    return encolar(this.actor, () => iniciarSesion(this.actor, anterior, recuperar)).catch(mostrarError);
  }
}
