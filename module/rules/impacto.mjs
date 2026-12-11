/** Fórmulas, tiradas y progresión de impacto (pp. 84-90 y 95). */
import { CT } from "../config.mjs";
import { lanzarDado } from "./dice.mjs";

const { caras, formulaMinima, dadosExtraFueraConflicto, margenPorDadoEnConflicto } = CT.impacto;
const tablasImpacto = ["riesgo", "armas", "progresion", "horror"];
const patronFormula = new RegExp("^([1-9]\\d*)d" + caras + "(?:\\s*\\+\\s*(\\d+))?$", "i");

export function leerFormula(formula) {
  const campos = typeof formula === "string" && patronFormula.exec(formula.trim());
  if (!campos) return null;
  const dados = Number(campos[1]);
  const bono = Number(campos[2] ?? 0);
  return Number.isSafeInteger(dados) && Number.isSafeInteger(bono) ? { dados, bono } : null;
}

export function formulaEnTabla(formula, tabla) {
  const valores = leerFormula(formula);
  if (!valores) return null;
  const base = `${valores.dados}d${caras}`;
  const formulaNormalizada = valores.bono > 0 ? `${base}+${valores.bono}` : base;
  for (const clave of tablasImpacto) {
    if (tabla !== undefined && clave !== tabla) continue;
    const fila = CT.tablas[clave].filas.find(fila => fila.formula === formulaNormalizada);
    if (fila) return { tabla: clave, fila: fila.clave };
  }
  return null;
}

export function bajarFila(formula, tabla) {
  if (!tablasImpacto.includes(tabla)) return null;
  const coincidencia = formulaEnTabla(formula, tabla);
  if (!coincidencia) return null;
  const filas = CT.tablas[tabla].filas;
  const indice = filas.findIndex(({ clave }) => clave === coincidencia.fila);
  return filas[indice - 1]?.formula ?? formulaMinima;
}

export function formulaProgresion(puntuacion) {
  if (!Number.isSafeInteger(puntuacion) || puntuacion < 0) return null;
  return CT.tablas.progresion.filas.find(({ maximo }) => puntuacion <= maximo)?.formula ?? null;
}

export function dadosCritico(margen) {
  return Math.max(0, Math.floor(margen / margenPorDadoEnConflicto));
}

export function tirar(formula, extra = 0, rng) {
  const valores = leerFormula(formula);
  if (!valores) throw new RangeError("La fórmula de impacto debe usar dados de seis y un bono opcional.");
  if (!Number.isSafeInteger(extra) || extra < 0 || !Number.isSafeInteger(valores.dados + extra)) {
    throw new RangeError("La cantidad de dados extra debe ser un entero no negativo.");
  }
  const { dados, bono } = valores;
  const tiradas = [];
  let total = bono;
  for (let indice = 0; indice < dados + extra; indice++) {
    const cadena = [];
    let valor;
    do {
      valor = lanzarDado(caras, rng);
      cadena.push(valor);
      total += valor;
    } while (valor === caras);
    tiradas.push(cadena);
  }
  return { tiradas, bono, total };
}

/** Aplica una acción a la meta. Tras un fallo, null indica decisión pendiente de la DJ. */
export function progresion({
  acumulado = 0, meta, resultado, criticoComoDado = false, continuarTrasFallo = null,
}, rng) {
  if (acumulado >= meta) {
    return { acumulado, completada: true, tirada: null, puedeContinuar: false };
  }
  if (!resultado.exito) {
    return { acumulado, completada: false, tirada: null, puedeContinuar: continuarTrasFallo };
  }
  const extra = resultado.critico && criticoComoDado ? dadosExtraFueraConflicto : 0;
  const tirada = tirar(formulaProgresion(resultado.puntuacion), extra, rng);
  const nuevoAcumulado = acumulado + tirada.total;
  return {
    acumulado: nuevoAcumulado, completada: nuevoAcumulado >= meta, tirada, puedeContinuar: nuevoAcumulado < meta,
  };
}
