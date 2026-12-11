import assert from "node:assert/strict";
import test from "node:test";
import { bajarFila, dadosCritico, formulaEnTabla, formulaProgresion, leerFormula, progresion, tirar } from "../module/rules/impacto.mjs";
import { dadosFijos } from "./fixtures/dados.mjs";

const d6 = (...valores) => dadosFijos(...valores.map(valor => [6, valor]));

function impactoConDados(formula, extra, ...valores) {
  const dados = d6(...valores);
  const resultado = tirar(formula, extra, dados.rng);
  dados.comprobar();
  return resultado;
}

test("T-IM-01: 6 + 3 + un único bono = 10 (p. 86)", () => {
  assert.deepEqual(impactoConDados("1d6+1", 0, 6, 3), { tiradas: [[6, 3]], bono: 1, total: 10 });
  assert.deepEqual(impactoConDados("2d6+2", 0, 6, 6, 3, 6, 2),
    { tiradas: [[6, 6, 3], [6, 2]], bono: 2, total: 25 });
});

test("T-IM-01b: los dos daños del accidente y el veneno de fórmula libre (pp. 85 y 87)", () => {
  assert.equal(impactoConDados("1d6+3", 0, 5).total, 8);
  assert.equal(impactoConDados("2d6+1", 1, 3, 3, 4).total, 11);
  assert.deepEqual(impactoConDados("2d6+1", 1, 1, 2, 6, 3), { tiradas: [[1], [2], [6, 3]], bono: 1, total: 13 });
});

test("T-IM-02: fórmulas válidas, sin bonificador y con espacios", () => {
  assert.deepEqual(leerFormula("2d6+1"), { dados: 2, bono: 1 });
  assert.deepEqual(leerFormula(" 1D6 + 2 "), { dados: 1, bono: 2 });
  assert.deepEqual(leerFormula("3d6"), { dados: 3, bono: 0 });
  for (const formula of [null, "", "0d6", "1d10", "1d6-1", "1d6+1+2", "1d6 +", "2d6; 2"]) {
    assert.equal(leerFormula(formula), null);
    assert.throws(() => tirar(formula, 0, d6().rng), RangeError);
  }
  assert.throws(() => tirar("2d6", -1, d6().rng), RangeError);
});

test("T-IM-03: protección en su tabla, mínimo y fórmulas libres (p. 86, D5)", () => {
  for (const [tabla, formulas] of [
    ["riesgo", ["1d6", "1d6+2", "2d6+1", "3d6"]],
    ["armas", ["1d6", "1d6+1", "1d6+2", "2d6", "2d6+2", "3d6"]],
    ["progresion", ["1d6", "1d6+2", "2d6", "2d6+2"]],
    ["horror", ["1d6", "1d6+2", "2d6", "2d6+2"]],
  ]) {
    for (const [indice, formula] of formulas.entries()) {
      assert.equal(bajarFila(formula, tabla), formulas[Math.max(0, indice - 1)]);
    }
  }
  assert.deepEqual(formulaEnTabla(" 2d6 + 1 ", "riesgo"), { tabla: "riesgo", fila: "serio" });
  assert.deepEqual(formulaEnTabla("2d6"), { tabla: "armas", fila: "pistola" });
  assert.equal(formulaEnTabla("2d6+1", "armas"), null);
  assert.equal(bajarFila("1d6+3", "riesgo"), null);
  assert.equal(bajarFila("1d6+2", "distancia"), null);
  assert.equal(impactoConDados(bajarFila("2d6+1", "riesgo"), 0, 5).total, 7);
});

test("D2: +1d6 por cada decena completa de margen", () => {
  for (const [margen, extra] of [[-1, 0], [0, 0], [9, 0], [10, 1], [19, 1], [20, 2], [30, 3]]) {
    assert.equal(dadosCritico(margen), extra);
  }
  assert.equal(impactoConDados("1d6+1", dadosCritico(20), 1, 2, 3).total, 7);
});

test("T-IM-05: límites de progresión y ejemplo de la meta 18 corregido por D3 (pp. 88-89)", () => {
  for (const [puntuacion, formula] of [
    [0, "1d6"], [5, "1d6"], [6, "1d6+2"], [10, "1d6+2"], [11, "2d6"], [15, "2d6"],
    [16, "2d6+2"], [20, "2d6+2"], [21, null], [null, null],
  ]) assert.equal(formulaProgresion(puntuacion), formula);
  const dados = d6(2, 3, 6, 5);
  const primero = progresion({ meta: 18, resultado: { puntuacion: 13, exito: true, critico: false } }, dados.rng);
  assert.equal(primero.acumulado, 5);
  assert.equal(primero.puedeContinuar, true);
  const segundo = progresion({
    meta: 18, acumulado: primero.acumulado, resultado: { puntuacion: 9, exito: true, critico: false },
  }, dados.rng);
  dados.comprobar();
  assert.deepEqual(segundo, {
    acumulado: 18, completada: true, tirada: { tiradas: [[6, 5]], bono: 2, total: 13 }, puedeContinuar: false,
  });
});

test("T-IM-05: tras fallo decide la DJ y el crítico añade un dado si se elige", () => {
  const fallo = { meta: 18, acumulado: 4, resultado: { exito: false, pifia: true } };
  assert.deepEqual(progresion(fallo, d6().rng),
    { acumulado: 4, completada: false, tirada: null, puedeContinuar: null });
  assert.equal(progresion({ ...fallo, continuarTrasFallo: true }, d6().rng).puedeContinuar, true);
  assert.equal(progresion({ ...fallo, continuarTrasFallo: false }, d6().rng).puedeContinuar, false);
  assert.equal(progresion({ ...fallo, acumulado: 18 }, d6().rng).completada, true);
  const critico = { meta: 18, acumulado: 4, resultado: { puntuacion: 6, exito: true, critico: true } };
  const normal = d6(3);
  assert.equal(progresion(critico, normal.rng).acumulado, 9);
  normal.comprobar();
  const extra = d6(3, 4);
  assert.equal(progresion({ ...critico, criticoComoDado: true }, extra.rng).acumulado, 13);
  extra.comprobar();
});
