/**
 * Ciudad Telaraña: hoja del PJ (CT-21). ApplicationV2 con pestañas nativas de V13, sin jQuery.
 * CT-22: pestaña de habilidades (atributo cambiable, nivel, total y especialidades).
 * CT-23: derivados (personaje.derivados, en PjData.prepareDerivedData), virtud y trastornos, experiencia.
 * Sale en blanco (D22): con un atributo vacío, lo que depende de él se muestra como «—».
 */
import { ATRIBUTOS, HABILIDADES, PODERES } from "../data/claves.mjs";
import { costeSubida, costeVirtud } from "../rules/personaje.mjs";
import { dificultadHemorragia } from "../rules/salud.mjs";
import { dialogoAccion } from "../tiradas/accion.mjs";
import { dialogoHorror } from "../tiradas/horror.mjs";
import { solicitarCambioNivel } from "./nivel.mjs";

/**
 * Efectos de cada poder de Ciencia Torcida (cuatro por poder), leídos de los compendios de objetos que el usuario puede ver
 * (el de Ciencia Torcida es público, director 2026-12-13). Se guardan para la sesión.
 */
const efectosPoder = new Map();
async function cargarEfectos(claves) {
  const faltan = claves.filter((clave) => !efectosPoder.has(clave));
  if (!faltan.length) return;
  for (const clave of faltan) efectosPoder.set(clave, []);
  for (const pack of game.packs) {
    if (pack.documentName !== "Item" || !pack.testUserPermission(game.user, "OBSERVER")) continue;
    const indice = await pack.getIndex({ fields: ["system.poder"] });
    const ids = indice.filter((e) => e.type === "poder" && faltan.includes(e.system?.poder)).map((e) => e._id);
    if (!ids.length) continue;
    for (const item of await pack.getDocuments({ _id__in: ids })) efectosPoder.get(item.system.poder).push(item);
  }
  for (const clave of faltan) efectosPoder.get(clave).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function textoDificultad({ tipo, valor, valorAjeno } = {}) {
  if (tipo !== "numero") return game.i18n.localize(`CT.HojaItem.Dificultad.${tipo}`);
  return valorAjeno == null ? `${valor ?? "—"}` : game.i18n.format("CT.Hoja.DificultadAjena", { valor: valor ?? "—", ajeno: valorAjeno });
}
import { sesionDe } from "../tiradas/impacto.mjs";
import { recuperar } from "../tiradas/opciones.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;
const RUTA = "systems/ciudad-telarana/templates/actor/pj";

export class PjSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["ct", "ct-hoja", "ct-hoja-pj"],
    position: { width: 600, height: 720 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      quitarEspecialidad: PjSheet.#quitarEspecialidad,
      anadirEspecialidad: PjSheet.#anadirEspecialidadAccion,
      subirHabilidad: PjSheet.#subirHabilidad,
      crearVirtud: PjSheet.#crearVirtud,
      cambiarVirtud: PjSheet.#cambiarVirtud,
      abrirItem: PjSheet.#abrirItem,
      borrarItem: PjSheet.#borrarItem,
      tirarHabilidad: PjSheet.#tirarHabilidad,
      tirarPoder: PjSheet.#tirarPoder,
      cortarHemorragia: PjSheet.#cortarHemorragia,
      curar: PjSheet.#curar,
      terapia: PjSheet.#terapia,
      descansar: PjSheet.#descansar,
      tirarHorror: PjSheet.#tirarHorror,
      recuperarCiencia: PjSheet.#recuperarCiencia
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
    Object.assign(context, {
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
      habilidades: Object.entries(HABILIDADES).map(([clave, base]) => {
        const datos = system.habilidades[clave];
        const esCiencia = clave === "cienciaTorcida";
        const coste = costeSubida(datos.nivel);
        const limitado = game.settings.get("ciudad-telarana", "maximoHabilidad") === "puntuacion" ? datos.puntuacion : datos.nivel;
        const enLimite = (limitado ?? datos.nivel) >= CONFIG.CT.experiencia.habilidad.limite;
        return {
          clave,
          etiqueta: CONFIG.CT.habilidades[clave].etiqueta,
          nivel: datos.nivel,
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
            : [],
          // Con clic derecho en la fila se despliegan las especialidades; «+» solo si caben más.
          abierta: this.#especialidadesAbiertas.has(clave),
          puedeAnadir: datos.especialidades.length < system.especialidadesPermitidas[clave]
            && (!esCiencia || PODERES.some((p) => !datos.especialidades.includes(p)))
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
      // R-CI-03: Voluntad gastada en Ciencia Torcida pendiente de su condición de recuperación
      cienciaGastada: system.cienciaGastada.map((g, indice) => ({ indice, cantidad: g.cantidad, nota: g.nota,
        poder: game.i18n.localize(CONFIG.CT.poderes[g.poder]?.etiqueta ?? g.poder), recupera: `CT.HojaItem.Recuperacion.${g.recupera}` })),
      dificultadHemorragia: dificultadHemorragia(system.salud.heridaMayor),
      enriquecido: {
        descripcion: await enriquecer(system.descripcion),
        equipoPersonal: await enriquecer(system.equipoPersonal)
      }
    });
    // Dos columnas de 9 y, aparte y debajo, Ciencia Torcida con sus poderes siempre a la vista.
    const generales = context.habilidades.filter((h) => !h.esCiencia);
    context.columnasHabilidades = [generales.slice(0, 9), generales.slice(9)];
    context.ciencia = context.habilidades.find((h) => h.esCiencia);
    context.ciencia.sinVidente = context.virtud?.system.clave !== "vidente"; // sin Vidente no hay poderes (p. 72)
    const poderes = system.habilidades.cienciaTorcida.especialidades;
    await cargarEfectos(poderes);
    context.ciencia.poderes = await Promise.all(poderes.map(async (clave, indice) => ({
      clave, indice, abierto: this.#poderesAbiertos.has(clave),
      etiqueta: CONFIG.CT.poderes[clave] ? game.i18n.localize(CONFIG.CT.poderes[clave].etiqueta) : clave,
      efectos: await Promise.all((efectosPoder.get(clave) ?? []).map(async (item) => ({
        nombre: item.name, gasto: item.system.gasto, dificultad: textoDificultad(item.system.dificultad),
        efecto: await enriquecer(item.system.efecto)
      })))
    })));
    return context;
  }

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (partId in context.tabs) context.tab = context.tabs[partId];
    return context;
  }

  /** Quien solo observa la hoja también puede atender al PJ: hemorragia, curación y terapia (CT-36). */
  /** El nivel escrito a mano no se guarda directamente: lo autoriza la DJ (nivel.mjs). El campo vuelve a su valor. */
  _onChangeForm(formConfig, event) {
    const campo = event.target;
    if (campo?.dataset?.nivel) {
      const clave = campo.dataset.nivel;
      const hasta = Number(campo.value);
      campo.value = this.actor.system.habilidades[clave].nivel;
      if (Number.isInteger(hasta) && hasta >= 0 && hasta <= 10) solicitarCambioNivel(this.actor, clave, hasta);
      return;
    }
    return super._onChangeForm(formConfig, event);
  }

  _toggleDisabled(disabled) {
    super._toggleDisabled(disabled);
    for (const boton of this.form?.querySelectorAll("[data-ct-libre]") ?? []) boton.disabled = false;
  }

  #especialidadesAbiertas = new Set();
  #poderesAbiertos = new Set();

  async _onFirstRender(context, options) {
    await super._onFirstRender?.(context, options);
    // Poderes: clic derecho despliega u oculta sus efectos; Intro o espacio, tira.
    this.element.addEventListener("contextmenu", (event) => {
      const linea = event.target.closest?.(".ct-pnj-capacidad-tirar[data-poder]");
      if (!linea) return;
      event.preventDefault();
      event.stopPropagation();
      const clave = linea.dataset.poder;
      if (this.#poderesAbiertos.has(clave)) this.#poderesAbiertos.delete(clave); else this.#poderesAbiertos.add(clave);
      const elemento = linea.closest(".ct-pnj-capacidad");
      elemento.classList.toggle("abierta", this.#poderesAbiertos.has(clave));
      elemento.querySelector(".ct-pnj-capacidad-descripcion").hidden = !this.#poderesAbiertos.has(clave);
    });
    this.element.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches?.(".ct-pnj-capacidad-tirar[data-poder]")) {
        event.preventDefault();
        event.target.click();
      }
    });
    this.element.addEventListener("contextmenu", (event) => {
      const fila = event.target.closest?.(".ct-habilidad[data-habilidad]");
      if (!fila || event.target.closest("input, select, .ct-especialidades") || !fila.querySelector(".ct-especialidades")) return;
      event.preventDefault();
      const clave = fila.dataset.habilidad;
      if (this.#especialidadesAbiertas.has(clave)) this.#especialidadesAbiertas.delete(clave); else this.#especialidadesAbiertas.add(clave);
      const abierta = this.#especialidadesAbiertas.has(clave);
      fila.querySelector(".ct-especialidades").hidden = !abierta;
      fila.querySelector(".ct-permitidas")?.classList.toggle("abierta", abierta);
    });
  }

  /** El «+» abre una ventana pequeña con un único campo: el nombre (o el poder, en Ciencia Torcida). */
  static async #anadirEspecialidadAccion(event, target) {
    const clave = target.dataset.clave;
    const lista = this.actor.system.habilidades[clave].especialidades;
    const campo = clave === "cienciaTorcida"
      ? `<select name="valor" autofocus>${PODERES.filter((p) => !lista.includes(p))
        .map((p) => `<option value="${p}">${game.i18n.localize(CONFIG.CT.poderes[p].etiqueta)}</option>`).join("")}</select>`
      : `<input type="text" name="valor" autofocus>`;
    const valor = await foundry.applications.api.DialogV2.wait({
      window: { title: clave === "cienciaTorcida" ? "CT.Hoja.AnadirPoderTitulo"
        : game.i18n.format("CT.Hoja.AnadirEspecialidadTitulo", { habilidad: game.i18n.localize(CONFIG.CT.habilidades[clave].etiqueta) }) },
      classes: ["ct", "ct-dialogo-tirada"], position: { width: 360 },
      content: `<div class="ct-tirada-dialogo"><label class="ct-campo"><span>${game.i18n.localize(clave === "cienciaTorcida" ? "CT.Hoja.NuevoPoder" : "CT.Hoja.NombreEspecialidad")}</span>${campo}</label></div>`,
      buttons: [
        { action: "aceptar", label: "CT.Aceptar", icon: "fa-solid fa-check", default: true, callback: (e, b) => b.form.elements.valor.value.trim() },
        { action: "cancelar", label: "CT.Cancelar", icon: "fa-solid fa-xmark" }
      ],
      rejectClose: false
    });
    if (typeof valor === "string" && valor) return this.#anadirEspecialidad(clave, valor);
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

  /** Clic en un poder: tirada de Ciencia Torcida con ese poder ya elegido. */
  static #tirarPoder(event, target) {
    return dialogoAccion(this.actor, "cienciaTorcida", { especialidad: target.dataset.poder });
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
    return this.#atender("hemorragia", dificultadHemorragia(this.actor.system.salud.heridaMayor));
  }

  /** CT-36: curación (R-IM-09, p. 88), Inteligencia + Salud contra la Vida actual; con éxito, +1d6. Una vez al día: lo vigila la DJ. */
  static #curar() {
    return this.#atender("curacion", this.actor.system.vida.valor);
  }

  /**
   * CT-36: terapia (R-IM-13, p. 91), Inteligencia + Salud del terapeuta contra la Voluntad actual; +2, o +3 con crítico.
   * Una vez por sesión de la Crisálida: un jugador no puede repetirla; la DJ, sí, con aviso.
   */
  static #terapia() {
    const sesion = sesionDe(this.actor);
    if (sesion != null && this.actor.system.sesion.ultimaTerapia === sesion) {
      if (!game.user.isGM) return ui.notifications.warn("CT.Atencion.TerapiaHecha", { localize: true });
      ui.notifications.info("CT.Atencion.TerapiaRepetida", { localize: true });
    }
    return this.#atender("terapia", this.actor.system.voluntad.valor, "defensa"); // M-32: superar la Voluntad (pp. 91 y 157)
  }

  /** R-CI-03: la DJ confirma que se cumplió la condición de un gasto de Ciencia Torcida: devuelve la Voluntad y lo retira. */
  static async #recuperarCiencia(event, target) {
    if (!game.user.isGM) return;
    const { voluntad, cienciaGastada } = this.actor.system;
    const indice = Number(target.dataset.indice);
    const gasto = cienciaGastada[indice];
    if (!gasto || voluntad.valor == null) return;
    const valor = voluntad.max == null ? voluntad.valor + gasto.cantidad : Math.max(voluntad.valor, Math.min(voluntad.max, voluntad.valor + gasto.cantidad));
    await this.actor.update({ "system.voluntad.valor": valor, "system.cienciaGastada": cienciaGastada.filter((_, i) => i !== indice) });
  }

  /** Tira Salud quien atiende: el PJ del usuario si lo tiene (y no es el paciente); si no, el propio paciente. */
  #atender(atencion, dificultad, contra) {
    if (dificultad == null) return ui.notifications.warn("CT.Tirada.SinDificultad", { localize: true });
    const propio = game.user.character;
    const quien = propio?.type === "pj" && propio !== this.actor ? propio : this.actor;
    return dialogoAccion(quien, "salud", { dificultad, atencion, paciente: this.actor, ...(contra ? { contra } : {}) });
  }

  /** CT-36: recuperación diaria de Vida (R-IM-09, p. 88): 1 por día, 2 si solo descansa. */
  static async #descansar() {
    const { vida, salud } = this.actor.system;
    if (vida.valor == null) return;
    const reposo = await foundry.applications.api.DialogV2.wait({
      window: { title: "CT.Atencion.Descanso", icon: "fa-solid fa-bed" },
      classes: ["ct", "ct-dialogo-tirada"],
      content: `<p>${game.i18n.localize("CT.Atencion.DescansoPregunta")}</p>`,
      buttons: [
        { action: "dia", label: "CT.Atencion.DescansoDia", default: true, callback: () => false },
        { action: "reposo", label: "CT.Atencion.DescansoReposo", callback: () => true }
      ],
      rejectClose: false
    });
    if (reposo == null) return;
    const cantidad = CONFIG.CT.salud.curacion[reposo ? "reposo" : "diaria"];
    const r = recuperar({ valor: vida.valor, max: vida.max, cantidad, heridaMayor: salud.heridaMayor });
    await this.actor.update({ "system.vida.valor": r.valor, "system.salud.heridaMayor": r.heridaMayor });
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), content: `<div class="ct ct-mensaje-tirada"><p class="ct-mensaje-nota"><i class="fa-solid fa-bed"></i> ${game.i18n.format("CT.Atencion.RecuperaVida", { nombre: this.actor.name, cantidad, antes: vida.valor, despues: r.valor })}</p></div>` });
  }

  /** Subir una habilidad con experiencia personal: cuesta el nivel nuevo (R-EX-02, p. 102). */
  static async #subirHabilidad(event, target) {
    const { clave } = target.dataset;
    const { nivel } = this.actor.system.habilidades[clave];
    const coste = costeSubida(nivel);
    if (this.actor.system.experiencia < coste) return;
    const confirmado = await foundry.applications.api.DialogV2.confirm({
      window: { title: "CT.Hoja.SubirHabilidad" }, yes: { label: "CT.Si" }, no: { label: "CT.No" },
      content: `<p>${game.i18n.format("CT.Hoja.ConfirmarSubida", {
        habilidad: game.i18n.localize(CONFIG.CT.habilidades[clave].etiqueta), nivel: nivel + 1, coste })}</p>`
    });
    if (!confirmado) return;
    return this.actor.update({
      [`system.habilidades.${clave}.nivel`]: nivel + 1,
      "system.experiencia": this.actor.system.experiencia - coste
    });
  }

  /**
   * D27 (R-EX-03, p. 103): cambiar o recuperar la virtud cuesta 10 PX. Se elige una que no tenga otro miembro de la Crisálida;
   * la anterior se borra y la nueva se crea en el mismo paso.
   */
  static async #cambiarVirtud() {
    const actor = this.actor;
    const coste = costeVirtud();
    if (actor.system.experiencia < coste) return ui.notifications.warn(game.i18n.format("CT.Hoja.SinPX", { coste }));
    const CT = CONFIG.CT;
    const actual = actor.items.find((i) => i.type === "virtud" && !i.system.negativa);
    const crisalida = game.actors.find((a) => a.type === "crisalida" && a.system.miembros.has(actor.uuid));
    const ocupadas = [...(crisalida?.system.miembros ?? [])].filter((u) => u !== actor.uuid).flatMap((u) => fromUuidSync(u)?.items?.contents ?? [])
      .filter((i) => i.type === "virtud" && !i.system.negativa).map((i) => i.system.clave);
    const virtudes = Object.entries(CT.virtudes).filter(([clave]) => clave !== actual?.system.clave && !ocupadas.includes(clave))
      .map(([clave, v]) => ({ valor: clave, etiqueta: game.i18n.localize(v.etiqueta) }));
    const habilidades = Object.entries(CT.habilidades).map(([clave, h]) => ({ valor: clave, etiqueta: game.i18n.localize(h.etiqueta) }));
    const opciones = (lista) => lista.map((o) => `<option value="${o.valor}">${o.etiqueta}</option>`).join("");
    const datos = await foundry.applications.api.DialogV2.prompt({
      window: { title: "CT.Hoja.CambiarVirtudTitulo" }, classes: ["ct", "ct-dialogo-tirada"], position: { width: 420 },
      content: `<div class="ct-tirada-dialogo"><p>${game.i18n.format("CT.Hoja.CambiarVirtudAyuda", { coste, experiencia: actor.system.experiencia })}</p>
        <label class="ct-campo"><span>${game.i18n.localize("CT.Hoja.Virtud")}</span><select name="virtud">${opciones(virtudes)}</select></label>
        <label class="ct-campo"><span>${game.i18n.localize("CT.Hoja.HabilidadVirtuoso")}</span><select name="habilidad">${opciones(habilidades)}</select></label></div>`,
      ok: { label: "CT.Si", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }, rejectClose: false
    });
    if (!datos?.virtud || actor.system.experiencia < coste) return;
    if (actual) await actual.delete();
    await actor.createEmbeddedDocuments("Item", [{ type: "virtud", name: game.i18n.localize(CT.virtudes[datos.virtud].etiqueta),
      system: { clave: datos.virtud, habilidadElegida: datos.virtud === "virtuoso" ? datos.habilidad : null } }]);
    return actor.update({ "system.experiencia": actor.system.experiencia - coste });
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
