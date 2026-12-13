/**
 * Ciudad Telaraña: punto de entrada del sistema.
 * Publica la configuración (CT-11), registra los modelos de datos y el documento Item (CT-15) la hoja del PJ (CT-21), la de PNJ (CT-41) y las de ítem (CT-42); ajustes de mundo (CT-23); generador (CT-24) y su acceso por socket (CT-25); desglose de los mensajes de tirada (CT-32); token enlazado de los PJ (CT-34).
 */
import { CT } from "./config.mjs";
import { PjData, PnjData, CrisalidaData } from "./data/actores.mjs";
import { HabilidadData, VirtudData, ArmaData, EquipoData, PoderData, RitualData, NudoData, CapacidadData } from "./data/items.mjs";
import { CTItem } from "./documents/item.mjs";
import { PjSheet } from "./sheets/pj-sheet.mjs";
import { PnjSheet } from "./sheets/pnj-sheet.mjs";
import { CrisalidaSheet } from "./sheets/crisalida-sheet.mjs";
import { CTItemSheet, TIPOS_ITEM_CT } from "./sheets/item-sheet.mjs";
import { GeneradorPj } from "./generador/generador.mjs";
import { activarSocketGenerador, puedeUsarGenerador, registrarAjustesGenerador } from "./generador/acceso.mjs";
import { alPintarMensaje } from "./tiradas/accion.mjs";
import { conflictoActivo, dialogoCrear, estadoDe, revisarFin } from "./conflicto/gestor.mjs";
import { VentanaConflicto } from "./conflicto/ventana.mjs";

Hooks.once("init", () => {
  CONFIG.CT = CT;
  Object.assign(CONFIG.Actor.dataModels, { pj: PjData, pnj: PnjData, crisalida: CrisalidaData });
  Object.assign(CONFIG.Item.dataModels, {
    habilidad: HabilidadData, virtud: VirtudData, arma: ArmaData, equipo: EquipoData,
    poder: PoderData, ritual: RitualData, nudo: NudoData, capacidad: CapacidadData
  });
  CONFIG.Item.documentClass = CTItem;
  // Ajustes de mundo de las decisiones abiertas 2 y 3 (CONTRATOS 3); los demás llegan con sus etapas.
  game.settings.register("ciudad-telarana", "especialidadesCienciaTorcida", {
    name: "CT.Ajustes.EspecialidadesCienciaTorcida.Nombre", hint: "CT.Ajustes.EspecialidadesCienciaTorcida.Pista",
    scope: "world", config: true, type: String, default: CT.cienciaTorcida.ajustePorDefecto, requiresReload: true,
    choices: { cadaTres: "CT.Ajustes.EspecialidadesCienciaTorcida.cadaTres", general: "CT.Ajustes.EspecialidadesCienciaTorcida.general" }
  });
  game.settings.register("ciudad-telarana", "maximoHabilidad", {
    name: "CT.Ajustes.MaximoHabilidad.Nombre", hint: "CT.Ajustes.MaximoHabilidad.Pista",
    scope: "world", config: true, type: String, default: "nivel", requiresReload: true,
    choices: { nivel: "CT.Ajustes.MaximoHabilidad.nivel", puntuacion: "CT.Ajustes.MaximoHabilidad.puntuacion" }
  });
  game.settings.register("ciudad-telarana", "temaHojas", { // CT-60: hojas y ventanas del sistema en claro, salvo que cada usuario elija oscuro
    name: "CT.Ajustes.TemaHojas.Nombre", hint: "CT.Ajustes.TemaHojas.Pista",
    scope: "client", config: true, type: String, default: "light", requiresReload: true,
    choices: { light: "CT.Ajustes.TemaHojas.light", dark: "CT.Ajustes.TemaHojas.dark" }
  });
  game.settings.register("ciudad-telarana", "dadoArmaConflicto", { // D2: desactivado por defecto
    name: "CT.Ajustes.DadoArmaConflicto.Nombre", hint: "CT.Ajustes.DadoArmaConflicto.Pista",
    scope: "world", config: true, type: Boolean, default: false
  });
  game.settings.register("ciudad-telarana", "modoHorror", {
    name: "CT.Ajustes.ModoHorror.Nombre", hint: "CT.Ajustes.ModoHorror.Pista",
    scope: "world", config: true, type: String, default: CT.salud.horror.modoPorDefecto,
    choices: { horrorTira: "CT.Ajustes.ModoHorror.horrorTira", pjTira: "CT.Ajustes.ModoHorror.pjTira" }
  });
  game.settings.register("ciudad-telarana", "escenaInicial", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.registerMenu("ciudad-telarana", "menuEscenaInicio", {
    name: "CT.Ajustes.EscenaInicio.Nombre", label: "CT.Ajustes.EscenaInicio.Boton", hint: "CT.Ajustes.EscenaInicio.Pista",
    icon: "fa-solid fa-map", type: MenuEscenaInicio, restricted: true
  });
  registrarAjustesGenerador();
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "ciudad-telarana", PnjSheet, {
    types: ["pnj"], makeDefault: true, label: "CT.HojaPnj.EtiquetaHoja"
  });
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "ciudad-telarana", CrisalidaSheet, {
    types: ["crisalida"], makeDefault: true, label: "CT.HojaCrisalida.EtiquetaHoja"
  });
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Actor, "ciudad-telarana", PjSheet, {
    types: ["pj"], makeDefault: true, label: "CT.Hoja.Pj"
  });
  foundry.applications.apps.DocumentSheetConfig.registerSheet(Item, "ciudad-telarana", CTItemSheet, {
    types: TIPOS_ITEM_CT, makeDefault: true, label: "CT.HojaItem.EtiquetaHoja"
  });
  console.log("Ciudad Telaraña | Iniciando el sistema");
});

Hooks.once("ready", activarSocketGenerador);

// Escena de inicio por defecto (director, 2026-12-13): fondo negro, sin visión de tokens, sin cuadrícula y en la barra de navegación.
// En un mundo nuevo sustituye a la escena de bienvenida de Foundry (que crea el recorrido de bienvenida tras el «ready»);
// en uno sin escenas se crea al entrar la DJ. Una sola vez por mundo, para no volver a crearla si la DJ la borra.
const datosEscenaInicio = () => ({
  name: game.i18n.localize("CT.EscenaInicio"), navigation: true, width: 1672, height: 941, padding: 0,
  background: { src: "systems/ciudad-telarana/assets/escena-inicio.webp" }, thumb: "systems/ciudad-telarana/assets/escena-inicio.webp", backgroundColor: "#000000",
  tokenVision: false, grid: { type: CONST.GRID_TYPES.GRIDLESS }, fog: { exploration: false }
});
async function crearEscenaInicio(extra = {}) {
  await game.settings.set("ciudad-telarana", "escenaInicial", true);
  const escena = await Scene.implementation.create({ ...datosEscenaInicio(), ...extra }, { keepId: true });
  if (!escena.active) await escena.activate();
  return escena;
}
/** Botón de la configuración del sistema: vuelve a crear la escena de inicio, tras confirmarlo, sin borrar ninguna. */
class MenuEscenaInicio extends foundry.applications.api.ApplicationV2 {
  async render() {
    const si = await foundry.applications.api.DialogV2.confirm({
      window: { title: "CT.Ajustes.EscenaInicio.Nombre" }, content: `<p>${game.i18n.localize("CT.Ajustes.EscenaInicio.Confirmar")}</p>`
    });
    if (si) { await crearEscenaInicio(); ui.notifications.info("CT.Ajustes.EscenaInicio.Hecho", { localize: true }); }
    return this;
  }
}
Hooks.once("ready", () => {
  if (!game.user.isActiveGM || game.settings.get("ciudad-telarana", "escenaInicial")) return;
  const nuevo = !(game.actors.size + game.scenes.size + game.items.size + game.journal.size);
  if (nuevo && game.tours.get("core.welcome")?.status === foundry.nue.Tour.STATUS.UNSTARTED) {
    game.nue.createDefaultScene = (datos = {}) => crearEscenaInicio({ ...datos, _id: "NUEDEFAULTSCENE0" });
  } else if (!game.scenes.size) crearEscenaInicio();
});

// Descripciones y notas siempre editables (sin botón de edición): el editor de Foundry solo guarda con Ctrl+S,
// su botón o al destruirse, así que se guarda también al salir de él.
document.addEventListener("focusout", (evento) => {
  const editor = evento.target.closest?.("prose-mirror:not([toggled])");
  if (!editor || editor.disabled || editor.contains(evento.relatedTarget)) return;
  const documento = foundry.applications.instances.get(editor.closest(".application")?.id)?.document;
  if (!documento?.isOwner || !editor.name?.startsWith("system.")) return;
  const valor = editor.value;
  if (valor !== (foundry.utils.getProperty(documento, editor.name) ?? "")) documento.update({ [editor.name]: valor });
}, true);
Hooks.on("renderChatMessageHTML", alPintarMensaje);

/* CT-60: opciones de los desplegables, sacadas de las tablas de config.mjs (nada escrito a mano en las plantillas). */
const opcionesTabla = {
  formulas: () => {
    const porFormula = new Map();
    for (const tabla of ["armas", "riesgo", "progresion", "horror"]) for (const f of CONFIG.CT.tablas[tabla].filas) {
      porFormula.set(f.formula, [...(porFormula.get(f.formula) ?? []), game.i18n.localize(f.etiqueta)]);
    }
    return [...porFormula].map(([valor, nombres]) => ({ valor, etiqueta: nombres.join(" · ") }));
  },
  horror: () => CONFIG.CT.tablas.horror.filas.map((f) => ({ valor: f.horror, etiqueta: `${game.i18n.localize(f.etiqueta)} (${f.formula})` })),
  dificultad: () => [...CONFIG.CT.tablas.dificultad.filas, ...CONFIG.CT.tablas.distancia.filas]
    .map((f) => ({ valor: f.dificultad, etiqueta: game.i18n.localize(f.etiqueta) }))
};
Hooks.once("init", () => {
  // H07: las fuentes llevan a veces «:uuid» para no fundir dos apoyos distintos; se traduce la parte base
  Handlebars.registerHelper("ctFuente", (fuente) => game.i18n.localize(`CT.Tirada.Fuente.${String(fuente).split(":")[0]}`));
  Handlebars.registerHelper("ctRango", (desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i));
  Handlebars.registerHelper("ctOpciones", (tipo) => opcionesTabla[tipo]());
});

/* CT-60: las ventanas del sistema (clase «ct») y los diarios llevan el tema del ajuste temaHojas, sea cual sea el de Foundry. */
Hooks.on("renderApplicationV2", (app, html) => {
  const el = app.element;
  if (el?.classList.contains("journal-sheet")) el.classList.add("ct-diario");
  else if (!el?.classList.contains("ct")) return;
  // CT-60: cada hoja de actor elige al abrirse dónde va su telaraña de fondo; el elemento se conserva entre renders
  if (!el.dataset.ctTelarana && el.matches(".ct-hoja-pj, .ct-hoja-pnj, .ct-hoja-crisalida")) {
    const posiciones = ["inf-izq", "inf-der", "inf-centro", "sup-der", "med-izq", "med-der"];
    el.dataset.ctTelarana = posiciones[Math.floor(Math.random() * posiciones.length)];
  }
  const tema = game.settings.get("ciudad-telarana", "temaHojas");
  if (el.classList.contains(`theme-${tema}`) && el.classList.contains("themed")) return;
  el.classList.remove("theme-light", "theme-dark");
  el.classList.add("themed", `theme-${tema}`);
});

/* CT-52: gestor de conflicto (D24). Botones en el registro de combates, ventana y comprobación tras el daño. */
Hooks.on("renderCombatTracker", (app, html) => {
  if (html.querySelector(".ct-conflicto-tracker")) return;
  const caja = document.createElement("div");
  caja.className = "ct ct-conflicto-tracker";
  const boton = (etiqueta, accion) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<i class="fa-solid fa-swords"></i> ${game.i18n.localize(etiqueta)}`;
    b.addEventListener("click", accion);
    caja.append(b);
  };
  const activo = conflictoActivo() ?? game.combats.find((c) => estadoDe(c));
  if (activo) boton("CT.Conflicto.Abrir", () => VentanaConflicto.abrir(activo));
  if (game.user.isGM) boton("CT.Conflicto.Nuevo", async () => { const c = await dialogoCrear(); if (c) VentanaConflicto.abrir(c); });
  if (caja.children.length) html.prepend(caja);
});
Hooks.on("createCombat", (combat) => { if (estadoDe(combat)) VentanaConflicto.abrir(combat); });
Hooks.on("updateCombat", () => VentanaConflicto.refrescar());
Hooks.on("deleteCombat", () => VentanaConflicto.refrescar());
Hooks.on("updateActor", (actor, cambios) => { // H19: solo si cambia lo que enseña la ventana (nombre, Vida o Voluntad)
  if ("name" in cambios || cambios.system?.vida || cambios.system?.voluntad) VentanaConflicto.refrescar(actor);
});
Hooks.on("ciudadTelarana.danioAplicado", revisarFin);

/** Los PJ nacen con el token enlazado: el daño aplicado a su token va a la hoja (CT-34). Se respeta un valor explícito. */
Hooks.on("preCreateActor", (actor, datos) => {
  if (actor.type === "pj" && datos.prototypeToken?.actorLink === undefined) actor.updateSource({ "prototypeToken.actorLink": true });
});

/** Botón «Crear personaje» en la pestaña de Actores: la DJ siempre; un jugador, si está autorizado (CT-25). */
Hooks.on("renderActorDirectory", (app, html) => {
  if (!puedeUsarGenerador() || html.querySelector(".ct-boton-generador")) return;
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "ct-boton-generador";
  boton.innerHTML = `<i class="fa-solid fa-user-plus"></i> ${game.i18n.localize("CT.Generador.Boton")}`;
  boton.addEventListener("click", () => new GeneradorPj().render(true));
  html.querySelector(".header-actions")?.after(boton);
});
