/**
 * Ciudad Telaraña: punto de entrada del sistema (CT-11).
 * Por ahora solo publica la configuración. Los modelos de datos llegan en CT-15 y las hojas en la fase 2.
 */
import { CT } from "./config.mjs";

Hooks.once("init", () => {
  CONFIG.CT = CT;
  console.log("Ciudad Telaraña | Iniciando el sistema");
});
