/** Avisa y restaura el valor guardado antes de que el formulario reenvíe una fórmula inválida. */
import { FORMULA_IMPACTO } from "../data/claves.mjs";

export function restaurarFormulaInvalida(evento, documento, campos) {
  const campo = evento.target;
  if (!Object.hasOwn(campos, campo?.name)) return false;
  const formula = campo.value.trim();
  if (!formula || FORMULA_IMPACTO.test(formula)) return false;

  campo.value = foundry.utils.getProperty(documento, campo.name) ?? "";
  ui.notifications.warn(game.i18n.format("CT.Hoja.FormulaNoValida", { campo: game.i18n.localize(campos[campo.name]) }));
  return true;
}
