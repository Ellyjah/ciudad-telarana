import assert from "node:assert/strict";
import test from "node:test";
import { alSalir, costeComun, mejorar, peligroVencido, quemar, rivalCurioseo, trasCurioseo } from "../module/rules/nudos.mjs";
import { dadosFijos } from "./fixtures/dados.mjs";

test("T-NU-01: deterioro al salir y vuelta de cerrado a entornado al vencer el peligro (pp. 99-100)", () => {
  for (const [actual, siguiente] of [
    ["abierto", "entornado"], ["entornado", "cerrado"], ["cerrado", "quemado"], ["quemado", "quemado"],
  ]) assert.equal(alSalir(actual), siguiente);
  assert.equal(peligroVencido("cerrado"), "entornado");
  assert.equal(peligroVencido("quemado"), "quemado");
  assert.throws(() => alSalir("inexistente"), RangeError);
});

test("T-NU-02: quemar un Nudo da un d6 simple a cada PJ presente, sin duplicados (p. 101)", () => {
  for (const estado of ["entornado", "cerrado"]) {
    const dados = dadosFijos([6, 6], [6, 2]);
    assert.deepEqual(quemar(estado, ["Actor.a", "Actor.b", "Actor.a"], dados.rng), {
      estado: "quemado", recuperaciones: [{ actorUuid: "Actor.a", cantidad: 6 }, { actorUuid: "Actor.b", cantidad: 2 }],
    });
    dados.comprobar();
  }
  for (const estado of ["abierto", "quemado"]) {
    assert.throws(() => quemar(estado, ["Actor.a"], dadosFijos().rng), RangeError);
  }
});

test("T-NU-03: tabla de curioseo con tres PJ y cambio después de terminar (pp. 101-102)", () => {
  const esperados = [
    ["abierto", 10, "1d6+2", 2, "siempre"], ["entornado", 15, "2d6", 2, 1],
    ["cerrado", 20, "3d6", 3, 2], ["quemado", 25, "3d6+6", 3, 2],
  ];
  for (const [estado, dificultad, impacto, rondas, paraGanar] of esperados) {
    assert.deepEqual(rivalCurioseo(estado, 3), { dificultad, impacto, rondas, paraGanar });
  }
  assert.throws(() => rivalCurioseo("cerrado", 0), RangeError);
  const cerrado = { terminado: true, curioseo: { nudoUuid: "Item.nudo", estadoInicial: "cerrado" } };
  assert.equal(trasCurioseo(cerrado), "quemado");
  assert.equal(trasCurioseo(cerrado, true), "entornado");
  assert.throws(() => trasCurioseo({ ...cerrado, terminado: false }), RangeError);
});

test("T-NU-04 y T-EX-03: mejora y costes compartidos (pp. 72 y 103)", () => {
  assert.equal(mejorar("entornado"), "abierto");
  assert.equal(mejorar("cerrado"), "entornado");
  assert.equal(mejorar("abierto"), "abierto");
  assert.equal(mejorar("quemado"), "quemado");
  assert.equal(costeComun("mejorar"), 6);
  assert.equal(costeComun("crear"), 12);
  assert.throws(() => costeComun("quemar"), RangeError);
});
