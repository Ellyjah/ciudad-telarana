import assert from "node:assert/strict";
import test from "node:test";
import { comparacionAccion, condicionesAccion, desgloseAccion, puntuacionAccion } from "../module/tiradas/opciones.mjs";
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

test("CT-32: el desglose marca el dado objetivo, las explosiones y la pifia", async () => {
  const { resolver } = await import("../module/rules/dice.mjs");
  const tirada = (valores, condiciones = []) => { let i = 0; return resolver({ puntuacion: 10, dificultad: 18, condiciones }, () => valores[i++]); };
  const explosion = desgloseAccion(tirada([3, 10, 10, 2, 7, 8])); // p. 82: medio 10, luego 7
  assert.equal(explosion.explota, true);
  assert.deepEqual(explosion.lanzamientos.map((l) => l.explosion), [false, true]);
  assert.deepEqual(explosion.lanzamientos.map((l) => l.dados.filter((d) => d.objetivo).map((d) => d.valor)), [[10], [7]]);
  assert.equal(explosion.suma, "10 + 7");
  const pifia = desgloseAccion(tirada([1, 1, 4]));
  assert.deepEqual(pifia.lanzamientos[0].dados.map((d) => d.pifia), [false, true, true]); // medio 1 y alto 4
  const pifiaBaja = desgloseAccion(tirada([1, 3, 9], [{ fuente: "criterioDJ", tipo: "desventaja" }]));
  assert.deepEqual(pifiaBaja.lanzamientos[0].dados.map((d) => d.pifia), [true, true, false]);
  const pifiaAlta = desgloseAccion(tirada([1, 1, 1], [{ fuente: "criterioDJ", tipo: "ventaja" }]));
  assert.deepEqual(pifiaAlta.lanzamientos[0].dados.map((d) => d.pifia), [true, true, true]); // D1
  assert.ok(desgloseAccion(tirada([4, 5, 6])).lanzamientos[0].dados.every((d) => !d.pifia));
});
