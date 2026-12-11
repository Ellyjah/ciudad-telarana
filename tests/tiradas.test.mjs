import assert from "node:assert/strict";
import test from "node:test";
import { aplicarDanio, comparacionAccion, condicionesAccion, condicionesHorror, desgloseAccion, horrorGana, formulaImpacto, puntuacionAccion, recuperar, validarAsignaciones } from "../module/tiradas/opciones.mjs";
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

test("CT-34: protección baja una fila en su tabla, mínimo 1d6 (D5, p. 86)", () => {
  assert.deepEqual(formulaImpacto({ formula: "2d6", tabla: "armas" }), { formula: "2d6", base: "2d6", protegida: false });
  assert.equal(formulaImpacto({ formula: "2d6", tabla: "armas", proteccion: true }).formula, "1d6+2");
  assert.equal(formulaImpacto({ formula: "2d6+1", tabla: "riesgo", proteccion: true }).formula, "1d6+2");
  assert.equal(formulaImpacto({ formula: "1d6", tabla: "riesgo", proteccion: true }).formula, "1d6");
  assert.equal(formulaImpacto({ formula: "2d6", proteccion: true }).formula, "1d6+2"); // libre: la busca en las tablas
  assert.equal(formulaImpacto({ formula: "1d6+3", proteccion: true }).error, "ProteccionSinTabla"); // p. 85: la edita la DJ
  assert.equal(formulaImpacto({ formula: "1d8" }).error, "FormulaInvalida");
});

test("CT-34: el reparto no supera el total (D19)", () => {
  const a = (cantidad, recurso = "vida") => ({ actorUuid: "Actor.x", recurso, cantidad });
  assert.deepEqual(validarAsignaciones([a(6), a(4, "voluntad")], 10), { ok: true, suma: 10 });
  assert.equal(validarAsignaciones([a(6), a(5)], 10).error, "SuperaTotal");
  assert.equal(validarAsignaciones([a(0)], 10).error, "AsignacionInvalida");
  assert.equal(validarAsignaciones([a(2, "suerte")], 10).error, "AsignacionInvalida");
  assert.equal(validarAsignaciones([], 10).error, "SinAsignaciones");
});

test("CT-34: daño, inhabilitado, muerte y hemorragia (p. 87)", () => {
  // Moha: 9 de Vida, recibe 13, Físico 5 → −4, inhabilitado; un punto más y muere
  assert.deepEqual(aplicarDanio({ recurso: "vida", valor: 9, heridaMayor: 0, fisico: 5 }, 13), { valor: -4, heridaMayor: 13, estado: "inhabilitado", hemorragia: 23 });
  assert.equal(aplicarDanio({ recurso: "vida", valor: -4, heridaMayor: 13, fisico: 5 }, 1).estado, "muerto");
  assert.equal(aplicarDanio({ recurso: "vida", valor: 20, heridaMayor: 13, fisico: 5 }, 4).heridaMayor, 13); // manda la más grave
  assert.deepEqual(aplicarDanio({ recurso: "voluntad", valor: 12 }, 5), { valor: 7 });
  assert.equal(aplicarDanio({ recurso: "vida", valor: null }, 5).sinRecurso, true); // D4
});

test("CT-35: Horror según quién tira, con Valiente (pp. 89-90, M-09)", async () => {
  const { tiradaHorror } = await import("../module/rules/salud.mjs");
  const dados = (...v) => { let i = 0; return () => v[i++]; };
  // Tira el Horror (por defecto): Valiente le pone desventaja
  const conValiente = condicionesHorror({ modo: "horrorTira", valiente: true });
  assert.deepEqual(conValiente, [{ fuente: "valiente", tipo: "desventaja" }]);
  const r1 = tiradaHorror({ horror: 10, defensaMental: 15, condiciones: conValiente }, dados(3, 6, 9)); // bajo 3 → 13
  assert.equal(r1.objetivo, "bajo");
  assert.equal(horrorGana(r1, "horrorTira"), false);
  const r2 = tiradaHorror({ horror: 10, defensaMental: 15, condiciones: [] }, dados(3, 6, 9)); // medio 6 → 16 > 15
  assert.equal(horrorGana(r2, "horrorTira"), true);
  // Tira el PJ (ejemplo de Alba, p. 90): 7 + 4 + 8 = 19 contra 23, falla y pierde Voluntad
  const r3 = tiradaHorror({ horror: 23, modo: "pjTira", puntuacionPj: 11, condiciones: condicionesHorror({ modo: "pjTira" }) }, dados(2, 8, 9));
  assert.equal(r3.total, 19);
  assert.equal(horrorGana(r3, "pjTira"), true);
  assert.deepEqual(condicionesHorror({ modo: "pjTira", valiente: true, criterioDJ: "desventaja" }).map((c) => c.tipo), ["desventaja", "ventaja"]);
});

test("CT-36: recuperar Vida y Voluntad sin pasar del máximo; la herida más grave se reinicia al máximo (M-31)", () => {
  assert.deepEqual(recuperar({ valor: 5, max: 20, cantidad: 4, heridaMayor: 7 }), { valor: 9, heridaMayor: 7 });
  assert.deepEqual(recuperar({ valor: 18, max: 20, cantidad: 6, heridaMayor: 7 }), { valor: 20, heridaMayor: 0 });
  assert.deepEqual(recuperar({ valor: -3, max: 14, cantidad: 2, heridaMayor: 13 }), { valor: -1, heridaMayor: 13 });
  assert.deepEqual(recuperar({ valor: 11, max: 28, cantidad: 2 }), { valor: 13 }); // ejemplo de Álex (p. 91)
  assert.deepEqual(recuperar({ valor: 25, max: 20, cantidad: 2 }), { valor: 25 }); // por encima no baja
  assert.deepEqual(recuperar({ valor: null, max: null, cantidad: 3 }), { sinRecurso: true, valor: null });
});
