import assert from "node:assert/strict";
import test from "node:test";
import { comparacionAccion, condicionesAccion, puntuacionAccion } from "../module/tiradas/opciones.mjs";
import { dadoObjetivo } from "../module/rules/dice.mjs";

test("CT-31: Virtuoso da ventaja solo en su habilidad (p. 72)", () => {
  const virtud = { clave: "virtuoso", habilidadElegida: "artes" };
  assert.deepEqual(condicionesAccion({ habilidad: "artes", virtud }), [{ fuente: "virtuoso", tipo: "ventaja" }]);
  assert.deepEqual(condicionesAccion({ habilidad: "sigilo", virtud }), []);
  assert.deepEqual(condicionesAccion({ habilidad: "artes", virtud: { clave: "veloz" } }), []);
});

test("CT-31: cada fuente cuenta una y gana la mayoría (D15, p. 81)", () => {
  const todas = condicionesAccion({ habilidad: "artes", virtud: { clave: "virtuoso", habilidadElegida: "artes" }, criterioDJ: "desventaja", accionEquipo: true, trastorno: true, ciencia: "desventaja" });
  assert.equal(todas.length, 5);
  assert.equal(dadoObjetivo(todas), "bajo"); // 2 ventajas contra 3 desventajas
  assert.equal(dadoObjetivo(condicionesAccion({ habilidad: "artes", accionEquipo: true, trastorno: true })), "medio");
  assert.equal(dadoObjetivo(condicionesAccion({ habilidad: "artes", criterioDJ: "ventaja" })), "alto");
});

test("CT-31: puntuación con y sin la especialidad (pp. 67-68)", () => {
  assert.equal(puntuacionAccion({ atributo: 6, nivel: 4 }), 10);
  assert.equal(puntuacionAccion({ atributo: 6, nivel: 4, especialidad: "Fotografía" }), 10);
  assert.equal(puntuacionAccion({ atributo: 6, nivel: 4, especialidad: "faltaAtributo" }), 6);
  assert.equal(puntuacionAccion({ atributo: 6, nivel: 4, especialidad: "faltaCero" }), 0);
  assert.equal(puntuacionAccion({ atributo: null, nivel: 4 }), null);
});

test("CT-31: igualar contra dificultad y superar contra defensa (D20)", () => {
  assert.equal(comparacionAccion("dificultad"), "igualar");
  assert.equal(comparacionAccion("defensa"), "superar");
});
