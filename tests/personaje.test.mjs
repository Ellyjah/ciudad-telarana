import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ATRIBUTOS, HABILIDADES } from "../module/data/claves.mjs";
import {
  costeNiveles, costeSubida, costeVirtud, derivados, especialidadesPermitidas, puntuacion, validarAtributos, validarReparto,
} from "../module/rules/personaje.mjs";

const reparto = {
  cuerpoACuerpo: 6, atletismo: 5, conviccion: 5, advertir: 4, artes: 4, salud: 3, sigilo: 3,
  cienciaTorcida: 2, informatica: 2, conducir: 2, comercio: 1, documentacion: 1, leyes: 1,
};
const atributos = { fisico: 6, destreza: 7, inteligencia: 6, percepcion: 6 };

function ficha(valores = atributos, niveles = reparto) {
  return {
    atributos: Object.fromEntries(ATRIBUTOS.map(clave => [clave, { valor: valores[clave] }])),
    habilidades: Object.fromEntries(Object.entries(HABILIDADES).map(([clave, { atributo }]) =>
      [clave, { atributo, nivel: niveles[clave] ?? 0, especialidades: [] }])),
    vida: { valor: 12 }, voluntad: { valor: 8 },
  };
}

test("T-PJ-01: 25 puntos, mínimo de 1 y aviso por debajo de 3 (pp. 66-67)", () => {
  assert.deepEqual(validarAtributos(atributos), { ok: true, avisos: [] });
  assert.deepEqual(validarAtributos(ficha().atributos), { ok: true, avisos: [] });
  const excepcional = validarAtributos({ fisico: 2, destreza: 10, inteligencia: 9, percepcion: 4 });
  assert.equal(excepcional.ok, true);
  assert.deepEqual(excepcional.avisos, [
    { clave: "CT.Avisos.AtributoBajo", datos: { atributo: "CT.Atributo.fisico", minimo: 3 } },
  ]);
  for (const fisico of [0, 11, 6.5, null, "6"]) {
    assert.equal(validarAtributos({ ...atributos, fisico }).ok, false);
  }
  assert.equal(validarAtributos({ ...atributos, fisico: 5 }).avisos[0].clave, "CT.Avisos.TotalAtributos");
});

test("T-PJ-02: reparto completo, paso extra y Ciencia Torcida en el paso incorrecto (pp. 67 y 72)", () => {
  assert.deepEqual(validarReparto(reparto), { ok: true, avisos: [] });
  assert.equal(validarReparto(ficha().habilidades).ok, true);
  assert.equal(validarReparto({ ...reparto, noticias: 6 }).ok, false);
  const cienciaEnPaso4 = validarReparto({ ...reparto, cienciaTorcida: 3, salud: 2 });
  assert.equal(cienciaEnPaso4.ok, false);
  assert.equal(cienciaEnPaso4.avisos[0].clave, "CT.Avisos.PasoCienciaTorcida");
  assert.equal(validarReparto({ ...reparto, cuerpoACuerpo: 6.5 }).ok, false);
  assert.equal(validarReparto({ ...reparto, inventada: 1 }).ok, false);
  const versatil = { ...reparto, noticias: 2, humanidades: 1 };
  assert.equal(validarReparto(versatil, true).ok, true);
  assert.equal(validarReparto(versatil).ok, false);
  assert.equal(validarReparto(reparto, true).ok, false);
});

test("T-PJ-03: suma y atributo alternativo, incluida una ficha parcial (pp. 67 y 69)", () => {
  assert.equal(puntuacion(7, 3), 10);
  assert.equal(puntuacion(7, 0), 7);
  assert.equal(puntuacion(null, 3), null);
  const system = ficha();
  const habitual = derivados(system).iniciativa;
  system.habilidades.atletismo.atributo = "destreza";
  assert.equal(derivados(system).habilidades.atletismo.puntuacion, 12);
  assert.equal(derivados(system).iniciativa, habitual); // M-30: la Iniciativa sigue con el Físico (pp. 69 y 71)
  assert.notEqual(habitual, 17);
});

test("T-PJ-04: especialidades al nivel inicial, 4 y 8, incluido Atletismo (pp. 68-69)", () => {
  for (const [nivel, cantidad] of [[0, 0], [1, 1], [3, 1], [4, 2], [7, 2], [8, 3], [10, 3]]) {
    assert.equal(especialidadesPermitidas("artes", nivel), cantidad);
    assert.equal(especialidadesPermitidas("atletismo", nivel), cantidad);
    assert.equal(especialidadesPermitidas("advertir", nivel), 0);
  }
});

test("T-PJ-05: Ciencia Torcida con ambos ajustes y acceso por Vidente (pp. 68 y 113)", () => {
  for (const [nivel, cadaTres, general] of [[0, 0, 0], [1, 1, 1], [3, 2, 1], [5, 2, 2], [6, 3, 2], [9, 4, 3]]) {
    assert.equal(especialidadesPermitidas("cienciaTorcida", nivel), cadaTres);
    assert.equal(especialidadesPermitidas("cienciaTorcida", nivel, { especialidadesCienciaTorcida: "cadaTres" }), cadaTres);
    assert.equal(especialidadesPermitidas("cienciaTorcida", nivel, { especialidadesCienciaTorcida: "general" }), general);
  }
  const system = ficha(atributos, { ...reparto, cienciaTorcida: 3 });
  const clave = "cienciaTorcida";
  assert.equal(derivados(system).especialidadesPermitidas[clave], 0);
  assert.equal(derivados(system, [{ clave: "vidente", negativa: true }]).especialidadesPermitidas[clave], 0);
  assert.equal(derivados(system, [{ clave: "vidente", negativa: false }]).especialidadesPermitidas[clave], 2);
  assert.equal(derivados(system, [{ clave: "vidente", negativa: false }],
    { especialidadesCienciaTorcida: "general" }).especialidadesPermitidas[clave], 1);
});

test("T-PJ-06: derivados, Vital y Voluntarioso (pp. 71-72 y 87)", () => {
  const system = ficha();
  const original = structuredClone(system);
  const base = derivados(system);
  assert.deepEqual(base.vida, { max: 22 });
  assert.deepEqual(base.voluntad, { max: 24 });
  assert.equal(base.defensaFisica, 17);
  assert.equal(base.defensaMental, 16);
  assert.equal(base.iniciativa, 16);
  assert.equal(base.estadoVida, "normal");
  const vital = derivados(system, [{ clave: "vital", negativa: false }, { clave: null, negativa: true }]);
  assert.equal(vital.vida.max, 27);
  assert.equal(vital.voluntad.max, 24);
  assert.equal(vital.avisos.some(({ clave }) => clave === "CT.Avisos.VariasVirtudesPositivas"), false);
  const voluntarioso = derivados(system, [{ clave: "voluntarioso", negativa: false }]);
  assert.equal(voluntarioso.voluntad.max, 30);
  assert.equal(voluntarioso.vida.max, 22);
  assert.deepEqual(system, original);
  system.vida.valor = -6;
  assert.equal(derivados(system).estadoVida, "muerto");
});

test("T-PJ-06: D22 conserva nulos sin afectar a los otros derivados (pp. 71-72)", () => {
  const system = ficha({ ...atributos, fisico: null }, reparto);
  system.vida.valor = null;
  const parcial = derivados(system);
  assert.equal(parcial.vida.max, null);
  assert.equal(parcial.defensaFisica, null);
  assert.equal(parcial.iniciativa, null);
  assert.equal(parcial.habilidades.atletismo.puntuacion, null);
  assert.equal(parcial.habilidades.conviccion.puntuacion, 11);
  assert.equal(parcial.voluntad.max, 24);
  const blanco = derivados({});
  assert.equal(blanco.vida.max, null);
  assert.equal(blanco.voluntad.max, null);
  assert.equal(blanco.avisos.length, 0);
});

test("T-EX-01 y T-EX-02: coste de subir, coste de virtud y los dos máximos (pp. 102-103)", () => {
  assert.equal(costeSubida(4), 5);
  assert.equal(costeSubida(4) + costeSubida(5), 11);
  assert.equal(costeNiveles(4, 6), 11);
  assert.equal(costeNiveles(7, 5), 13);
  assert.equal(costeNiveles(3, 3), 0);
  assert.equal(costeVirtud(), 10);
  const system = ficha(atributos, { ...reparto, cuerpoACuerpo: 5 });
  const porNivel = derivados(system, [], { maximoHabilidad: "nivel" });
  assert.equal(porNivel.avisos.some(({ clave }) => clave === "CT.Avisos.LimiteHabilidad"), false);
  const porPuntuacion = derivados(system, [], { maximoHabilidad: "puntuacion" });
  assert.ok(porPuntuacion.avisos.some(({ clave, datos }) => clave === "CT.Avisos.LimiteHabilidad" &&
    datos.habilidad === "CT.Habilidad.cuerpoACuerpo" && datos.valor === 11));
  assert.equal(porPuntuacion.habilidades.cuerpoACuerpo.puntuacion, 11);
  system.habilidades.cuerpoACuerpo.nivel = 11;
  assert.equal(derivados(system).avisos[0].datos.limite, 10);
});

test("Los avisos de validación son claves localizables", () => {
  const es = JSON.parse(readFileSync(new URL("../lang/es.json", import.meta.url), "utf8"));
  const system = ficha();
  system.habilidades.cienciaTorcida.especialidades = ["telon"];
  const avisos = [
    ...validarAtributos({ ...atributos, fisico: 0 }).avisos,
    ...validarAtributos({ ...atributos, fisico: 2 }).avisos,
    ...validarReparto({ ...reparto, cienciaTorcida: 3, noticias: 7 }).avisos,
    ...derivados(system, [{ clave: "vital" }, { clave: "voluntarioso" }], { maximoHabilidad: "puntuacion" }).avisos,
  ];
  assert.ok(avisos.length > 0);
  for (const { clave, datos } of avisos) {
    const texto = clave.split(".").reduce((grupo, parte) => grupo?.[parte], es);
    assert.equal(typeof texto, "string", clave);
    for (const [, marcador] of texto.matchAll(/\{(\w+)\}/g)) assert.ok(Object.hasOwn(datos, marcador), clave);
  }
});
