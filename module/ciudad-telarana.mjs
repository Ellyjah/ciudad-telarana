/**
 * Ciudad Telaraña: punto de entrada del sistema.
 * Publica la configuración (CT-11) y registra los modelos de datos y el documento Item (CT-15). Las hojas llegan en la fase 2.
 */
import { CT } from "./config.mjs";
import { PjData, PnjData, CrisalidaData } from "./data/actores.mjs";
import { HabilidadData, VirtudData, ArmaData, EquipoData, PoderData, RitualData, NudoData } from "./data/items.mjs";
import { CTItem } from "./documents/item.mjs";

Hooks.once("init", () => {
  CONFIG.CT = CT;
  Object.assign(CONFIG.Actor.dataModels, { pj: PjData, pnj: PnjData, crisalida: CrisalidaData });
  Object.assign(CONFIG.Item.dataModels, {
    habilidad: HabilidadData, virtud: VirtudData, arma: ArmaData, equipo: EquipoData,
    poder: PoderData, ritual: RitualData, nudo: NudoData
  });
  CONFIG.Item.documentClass = CTItem;
  console.log("Ciudad Telaraña | Iniciando el sistema");
});
