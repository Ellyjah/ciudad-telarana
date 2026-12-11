/**
 * Ciudad Telaraña: punto de entrada del sistema.
 * Publica la configuración (CT-11), registra los modelos de datos y el documento Item (CT-15) la hoja del PJ (CT-21), la de PNJ (CT-41) y las de ítem (CT-42); ajustes de mundo (CT-23); generador (CT-24) y su acceso por socket (CT-25); desglose de los mensajes de tirada (CT-32); token enlazado de los PJ (CT-34).
 */
import { CT } from "./config.mjs";
import { PjData, PnjData, CrisalidaData } from "./data/actores.mjs";
import { HabilidadData, VirtudData, ArmaData, EquipoData, PoderData, RitualData, NudoData } from "./data/items.mjs";
import { CTItem } from "./documents/item.mjs";
import { PjSheet } from "./sheets/pj-sheet.mjs";
import { PnjSheet } from "./sheets/pnj-sheet.mjs";
import { CrisalidaSheet } from "./sheets/crisalida-sheet.mjs";
import { CTItemSheet, TIPOS_ITEM_CT } from "./sheets/item-sheet.mjs";
import { GeneradorPj } from "./generador/generador.mjs";
import { activarSocketGenerador, puedeUsarGenerador, registrarAjustesGenerador } from "./generador/acceso.mjs";
import { alPintarMensaje } from "./tiradas/accion.mjs";

Hooks.once("init", () => {
  CONFIG.CT = CT;
  Object.assign(CONFIG.Actor.dataModels, { pj: PjData, pnj: PnjData, crisalida: CrisalidaData });
  Object.assign(CONFIG.Item.dataModels, {
    habilidad: HabilidadData, virtud: VirtudData, arma: ArmaData, equipo: EquipoData,
    poder: PoderData, ritual: RitualData, nudo: NudoData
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
  game.settings.register("ciudad-telarana", "modoHorror", {
    name: "CT.Ajustes.ModoHorror.Nombre", hint: "CT.Ajustes.ModoHorror.Pista",
    scope: "world", config: true, type: String, default: CT.salud.horror.modoPorDefecto,
    choices: { horrorTira: "CT.Ajustes.ModoHorror.horrorTira", pjTira: "CT.Ajustes.ModoHorror.pjTira" }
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
Hooks.on("renderChatMessageHTML", alPintarMensaje);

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
