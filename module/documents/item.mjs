/**
 * Ciudad Telaraña: documento Item (CT-15).
 * Al añadir un ítem a un actor aplica las restricciones de CONTRATOS 4.1-4.3:
 * tipos permitidos por actor, una sola virtud positiva por PJ y aviso si un PJ sin Vidente recibe un poder.
 */
import { ITEMS_PERMITIDOS } from "../data/claves.mjs";

export class CTItem extends Item {
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const actor = this.parent;
    if (!(actor instanceof Actor)) return;

    const permitidos = ITEMS_PERMITIDOS[actor.type];
    if (permitidos && !permitidos.includes(this.type)) {
      ui.notifications.warn(game.i18n.format("CT.Avisos.TipoNoPermitido", {
        item: game.i18n.localize(`TYPES.Item.${this.type}`),
        actor: game.i18n.localize(`TYPES.Actor.${actor.type}`)
      }));
      return false;
    }

    if (actor.type !== "pj") return;
    const virtudes = actor.items.filter((i) => i.type === "virtud");
    if (this.type === "virtud" && !this.system.negativa && virtudes.some((v) => !v.system.negativa)) {
      ui.notifications.warn(game.i18n.localize("CT.Avisos.SoloUnaVirtud"));
      return false;
    }
    if (this.type === "poder" && !virtudes.some((v) => !v.system.negativa && v.system.clave === "vidente")) {
      ui.notifications.warn(game.i18n.localize("CT.Avisos.PoderSinVidente"));
    }
  }
}
