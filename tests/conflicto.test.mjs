import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  aplicarAtaque, cerrarRonda, comprobarFin, condicionesAccion, crear, esUltimaRondaPosible, impactoAccion, iniciarRonda,
  ordenIniciativa, registrarAccion, reglasRival, sacrificio,
} from "../module/rules/conflicto.mjs";
import { trasCurioseo } from "../module/rules/nudos.mjs";
import { dadosFijos } from "./fixtures/dados.mjs";

const bandosBase = [
  { id: "pj", nombre: "Crisálida", participantes: ["Actor.pj"] },
  { id: "rival", nombre: "Rival", participantes: ["Actor.rival"] },
];
const bandoPrueba = id => ({ id, nombre: id, participantes: [`Actor.${id}`] });
const d6 = (...valores) => dadosFijos(...valores.map(valor => [6, valor]));
const d10 = (...valores) => dadosFijos(...valores.map(valor => [10, valor]));

function actuar(estado, id, impacto, opciones = {}, saludes) {
  return registrarAccion(estado, {
    actorUuid: `Actor.${id}`, bando: id, tipoAccion: "accion", impacto, ...opciones,
  }, saludes);
}

function abrir(estado, ids) {
  return iniciarRonda(estado, ids.map((id, indice) => ({ actorUuid: `Actor.${id}`, total: ids.length - indice })));
}

function resolverRonda(estado, impactos, opciones) {
  const ids = Object.keys(impactos);
  let actual = abrir(estado, ids);
  for (const id of ids) actual = actuar(actual, id, impactos[id]);
  return cerrarRonda(actual, opciones);
}

test("T-CO-01: estado serializable, objetivos y cierre sin mutación (pp. 93-94)", () => {
  const inicial = crear({
    tipoRival: "humanos", bandos: bandosBase, objetivos: { principal: "Abrir el acceso", secundario: "Evitar testigos" },
  });
  assert.equal(inicial.objetivoPrincipal, "Abrir el acceso");
  assert.equal(inicial.objetivoSecundario, "Evitar testigos");
  assert.deepEqual(JSON.parse(JSON.stringify(inicial)), inicial);
  const guardado = structuredClone(inicial);
  const primera = resolverRonda(inicial, { pj: 3, rival: 5 });
  const final = resolverRonda(primera, { pj: 1, rival: 2 });
  assert.deepEqual(inicial, guardado);
  assert.equal(primera.ronda, 2);
  assert.equal(primera.terminado, false);
  assert.deepEqual(final.victorias, { pj: 0, rival: 2 });
  assert.equal(final.ganador, "pj");
  assert.equal(final.ganadorSecundario, "rival");
});

test("T-CO-02: PJ y PNJ tiran Iniciativa, Veloz y explosión (p. 95, D14)", () => {
  const dados = d10(2, 5, 6, 3, 5, 10, 4, 6, 8);
  assert.deepEqual(ordenIniciativa([
    { actorUuid: "Actor.pj", iniciativa: 14 },
    { actorUuid: "Actor.rival", iniciativa: 12, veloz: true },
  ], dados.rng), [{ actorUuid: "Actor.rival", total: 30 }, { actorUuid: "Actor.pj", total: 19 }]);
  dados.comprobar();
  const empate = d10(1, 4, 9, 2, 4, 8);
  assert.deepEqual(ordenIniciativa([
    { actorUuid: "Actor.rival", iniciativa: 12 }, { actorUuid: "Actor.pj", iniciativa: 12 },
  ], empate.rng).map(({ actorUuid }) => actorUuid), ["Actor.rival", "Actor.pj"]);
  empate.comprobar();
});

test("T-CO-03: progresión de PJ y humanos, ficha de criaturas, arma opcional y crítico (pp. 95 y 98)", () => {
  const tipoAccion = "ataqueFisico";
  const critico = { tipoAccion, resultadoTirada: { exito: true, puntuacion: 11, margen: 20 } };
  const dados = d6(6, 2, 1, 3, 5);
  assert.deepEqual(impactoAccion({ ...critico, actor: { tipo: "pj" }, formulaArma: "1d6+2" }, dados.rng),
    { tiradas: [[6, 2], [1], [3], [5]], bono: 0, total: 17 });
  dados.comprobar();
  const base = { tipoAccion, resultadoTirada: { exito: true, puntuacion: 9, margen: 0 }, formulaArma: "2d6+1" };
  assert.equal(impactoAccion({ ...base, actor: { tipo: "pnj", categoria: "sectario" } }, d6(4).rng).total, 6);
  const criatura = { tipo: "pnj", categoria: "bestia", impactoAtaque: "3d6" };
  assert.equal(impactoAccion({ ...base, actor: criatura }, d6(2, 2, 3).rng).total, 7);
  const usaArma = { ...base, actor: criatura, usarDadoArmaEnConflictos: true };
  assert.equal(impactoAccion(usaArma, d6(4, 2).rng).total, 7);
  assert.equal(impactoAccion({ ...usaArma, tablaProteccion: "riesgo" }, d6(4).rng).total, 6);
  assert.equal(impactoAccion({ ...base, resultadoTirada: { exito: false } }, d6().rng), null);
});

test("T-CO-04: turnos, apoyo solo a un aliado pendiente y entorpecer solo con éxito (p. 95, D16)", () => {
  const bandos = [bandosBase[0], { ...bandosBase[1], participantes: ["Actor.rival", "Actor.aliado"] }];
  const inicial = crear({ tipoRival: "bestias", bandos });
  let abierto = abrir(inicial, ["pj", "rival", "aliado"]);
  assert.throws(() => actuar(abierto, "rival", 3), RangeError);
  abierto = actuar(abierto, "pj", 9, { tipoAccion: "entorpecer", objetivo: "Actor.aliado", resultadoTirada: { exito: true } });
  assert.throws(() => actuar(abierto, "pj", 3), RangeError);
  abierto = actuar(abierto, "rival", 9, { tipoAccion: "apoyar", objetivo: "Actor.aliado" });
  assert.deepEqual(condicionesAccion(abierto, "Actor.aliado"), [
    { fuente: "entorpecer:Actor.pj", tipo: "desventaja" },
    { fuente: "apoyar:Actor.rival", tipo: "ventaja" },
  ]);
  assert.throws(() => cerrarRonda(abierto), RangeError);
  assert.throws(() => actuar(abierto, "aliado", 0, { bando: "rival", tipoAccion: "apoyar", objetivo: "Actor.rival" }), /aún no/);
  abierto = actuar(abierto, "aliado", 5, { bando: "rival" });
  const siguiente = cerrarRonda(abierto);
  assert.deepEqual(siguiente.rondas[0].impactoPorBando, { pj: 0, rival: 5 });
  assert.deepEqual(condicionesAccion(siguiente, "Actor.aliado"), []);

  const fallo = actuar(abrir(inicial, ["pj", "rival"]), "pj", 5,
    { tipoAccion: "entorpecer", objetivo: "Actor.rival", resultadoTirada: { exito: false } });
  assert.deepEqual(condicionesAccion(fallo, "Actor.rival"), []);
});

test("T-CO-05: el empate no da victoria y amplía una ronda si impide decidir (p. 95, D18)", () => {
  const inicial = crear({ tipoRival: "bestias", bandos: bandosBase });
  const empate = resolverRonda(inicial, { pj: 4, rival: 4 });
  assert.equal(empate.rondas[0].ganador, null);
  assert.deepEqual(empate.victorias, { pj: 0, rival: 0 });
  const tercera = resolverRonda(empate, { pj: 5, rival: 1 });
  assert.equal(tercera.rondasPrevistas, 3);
  assert.equal(resolverRonda(tercera, { pj: 5, rival: 1 }).ganador, "pj");
});

test("T-CO-06: aplica D13 y el tipo de rival más alto (pp. 96-97 y 126)", () => {
  assert.equal(reglasRival({ categoria: "sectario" }).clave, "humanos");
  assert.equal(reglasRival({ categoria: "emisario" }).clave, "centinelasEmisarios");
  assert.equal(reglasRival(["pj", { categoria: "centinela" }, "principes", "humanos"]).clave, "principes");
  assert.throws(() => reglasRival(["humanos", "inventado"]), RangeError);
  assert.throws(() => crear({ tipoRival: "pj", rondas: 2, bandos: bandosBase }), RangeError);
});

for (const [tipoRival, numRondas, victorias, ganador] of [
  ["humanos", 2, ["rival", "rival"], "pj"],
  ["esperpentos", 2, ["pj", "rival"], "pj"],
  ["bestias", 2, ["pj", "rival", "rival"], "rival"],
  ["centinelasEmisarios", 3, ["pj", "rival", "pj"], "pj"],
  ["principes", 4, ["rival", "pj", "rival", "pj", "pj"], "pj"],
  ["monarcas", 5, ["pj", "pj", "rival", "pj", "pj"], "pj"],
  ["monarcas", 5, ["pj", "pj", "rival", "rival", "pj"], "rival"],
  ["pj", 3, ["pj", "pj", "rival"], "pj"],
]) {
  test(`T-CO-06: conflicto completo contra ${tipoRival}, gana ${ganador} (pp. 96-97)`, () => {
    let estado = crear({ tipoRival, bandos: bandosBase, rondas: numRondas });
    assert.equal(estado.rondasPrevistas, numRondas);
    for (const vencedor of victorias) {
      assert.equal(estado.terminado, false);
      estado = resolverRonda(estado, { pj: vencedor === "pj" ? 5 : 1, rival: vencedor === "rival" ? 5 : 1 });
    }
    assert.equal(estado.terminado, true);
    assert.equal(estado.ganador, ganador);
    assert.equal(estado.ganadorSecundario, victorias.at(-1));
    assert.equal(estado.rondas.length, victorias.length);
  });
}

test("T-CO-07: cuatro bandos, impacto acumulado, victoria anulada y una ronda añadida (p. 97)", () => {
  const inicial = crear({
    tipoRival: "bestias", bandos: [bandoPrueba("pj"), bandoPrueba("rival"), bandoPrueba("otro"), bandoPrueba("fuera")],
  });
  const segunda = resolverRonda(inicial, { pj: 6, rival: 7, otro: 5, fuera: 0 });
  assert.equal(segunda.bandos.find(({ id }) => id === "fuera").eliminado, true);
  assert.equal(segunda.victorias.rival, 1);
  const tercera = resolverRonda(segunda, { pj: 6, rival: 0, otro: 6 });
  assert.equal(tercera.bandos.find(({ id }) => id === "rival").eliminado, true);
  assert.equal(tercera.victorias.rival, 0);
  assert.equal(tercera.rondas[0].ganador, null);
  assert.equal(tercera.rondasPrevistas, 3);
  assert.equal(tercera.rondas[0].impactoPorBando.rival, 7);
});

test("T-CO-07: tres bandos y empate en el mínimo sin romper el estado (p. 97)", () => {
  const inicial = crear({ tipoRival: "bestias", bandos: [...bandosBase, bandoPrueba("otro")] });
  assert.throws(() => resolverRonda(inicial, { pj: 6, rival: 2, otro: 2 }), /empatados/);
  const siguiente = resolverRonda(inicial, { pj: 6, rival: 2, otro: 2 }, { eliminarEmpatado: "otro" });
  assert.equal(siguiente.bandos.at(-1).eliminado, true);
  assert.equal(siguiente.victorias.pj, 1);
  assert.equal(inicial.bandos.at(-1).eliminado, false);
});

test("T-CO-08: el Horror inicial no toma turno ni puntúa; el posterior sí (p. 98)", () => {
  const inicial = crear({ tipoRival: "centinelasEmisarios", bandos: bandosBase });
  const aparicion = actuar(inicial, "rival", 15, { tipoAccion: "ataqueMental", horrorInicial: true });
  assert.deepEqual(aparicion, inicial);
  let abierta = abrir(aparicion, ["rival", "pj"]);
  abierta = actuar(abierta, "rival", 6, { tipoAccion: "ataqueMental" });
  abierta = actuar(abierta, "pj", 3);
  assert.deepEqual(cerrarRonda(abierta).rondas[0].impactoPorBando, { pj: 3, rival: 6 });
});

test("T-CO-09: el mismo total se usa para la ronda y para repartir el daño (p. 98, D2 y D19)", () => {
  const ataque = { tipoAccion: "ataqueFisico", impacto: { total: 9 } };
  const reparto = [{ actorUuid: "Actor.rival", cantidad: 5 }, { actorUuid: "Actor.otro", cantidad: 4 }];
  assert.deepEqual(aplicarAtaque(ataque, reparto), [
    { actorUuid: "Actor.rival", recurso: "vida", cantidad: 5 },
    { actorUuid: "Actor.otro", recurso: "vida", cantidad: 4 },
  ]);
  assert.equal(aplicarAtaque({ ...ataque, tipoAccion: "ataqueMental" }, reparto)[0].recurso, "voluntad");
  assert.deepEqual(aplicarAtaque(ataque, reparto, { "Actor.rival": { vida: null }, "Actor.otro": { vida: 2 } }),
    [{ actorUuid: "Actor.otro", recurso: "vida", cantidad: 4 }]);
  assert.throws(() => aplicarAtaque(ataque, [{ actorUuid: "Actor.rival", cantidad: 10 }]), /supera/);
  assert.throws(() => aplicarAtaque(ataque, [{ actorUuid: "Actor.rival", recurso: "voluntad", cantidad: 2 }]), RangeError);
  assert.throws(() => aplicarAtaque(ataque, [reparto[0], reparto[0]]), RangeError);
  let estado = abrir(crear({ tipoRival: "bestias", bandos: bandosBase }), ["pj", "rival"]);
  estado = actuar(estado, "pj", ataque.impacto, { tipoAccion: ataque.tipoAccion });
  estado = actuar(estado, "rival", 2);
  assert.equal(cerrarRonda(estado).rondas[0].impactoPorBando.pj, 9);
});

test("T-CO-10: incapacitación, recursos nulos de Monarcas y secundario parcial (p. 98, D4)", () => {
  const inicial = crear({ tipoRival: "monarcas", bandos: bandosBase });
  const saludes = { "Actor.pj": { vida: 5, voluntad: 5, fisico: 4 }, "Actor.rival": { vida: null, voluntad: null } };
  assert.equal(comprobarFin(inicial, saludes).terminado, false);
  const parcial = actuar(abrir(inicial, ["rival", "pj"]), "rival", 8, { tipoAccion: "ataqueMental" });
  const final = comprobarFin(parcial, { ...saludes, "Actor.pj": { ...saludes["Actor.pj"], voluntad: 0 } });
  assert.equal(final.terminado, true);
  assert.equal(final.ganador, "rival");
  assert.equal(final.ganadorSecundario, "rival");
  assert.equal(final.bandos[0].eliminado, true);
  assert.equal(comprobarFin(inicial, { "Actor.pj": { vida: -4, fisico: 4 } }).ganador, "rival");
  assert.equal(comprobarFin(inicial, { "Actor.pj": { vida: 1, voluntad: 1 } }).terminado, false);
});

test("T-CO-11: sacrificio y Ventajista en ronda base y desempate (pp. 72 y 96-98, D17)", () => {
  let estado = crear({ tipoRival: "bestias", bandos: bandosBase });
  assert.equal(esUltimaRondaPosible(estado), false);
  estado = resolverRonda(estado, { pj: 1, rival: 4 });
  assert.equal(esUltimaRondaPosible(estado), true);
  let enCurso = abrir(estado, ["rival", "pj"]);
  enCurso = actuar(enCurso, "rival", 9);
  assert.throws(() => sacrificio(enCurso, "rival"), RangeError);
  const sacrificado = sacrificio(enCurso, "pj", "Actor.pj");
  assert.equal(sacrificado.rondas.at(-1).ganador, "pj");
  assert.equal(enCurso.rondas.at(-1).ganador, null);
  estado = cerrarRonda(sacrificado);
  assert.equal(estado.victorias.pj, 1);
  assert.equal(esUltimaRondaPosible(estado), true);
  const final = resolverRonda(estado, { pj: 2, rival: 1 });
  assert.equal(final.ganador, "pj");
  assert.equal(esUltimaRondaPosible(final), false);
});

test("T-CO-10: ninguna victoria automática si todos los bandos se incapacitan (p. 98)", () => {
  const inicial = crear({ tipoRival: "humanos", bandos: bandosBase });
  assert.throws(() => comprobarFin(inicial, { "Actor.pj": { vida: 0 }, "Actor.rival": { voluntad: 0 } }),
    { clave: "CT.Avisos.ConflictoSinBandosEnPie" });
  assert.ok(inicial.bandos.every(({ eliminado }) => !eliminado));
});

for (const [estadoInicial, rondas, valoresNudo, impactosPj, ganador, estadoTras] of [
  ["abierto", 2, [4], [1, 1], "pj", "entornado"],
  ["entornado", 2, [2, 2], [5, 6], "pj", "cerrado"],
  ["cerrado", 3, [2, 2], [5, 1, 5], "pj", "quemado"],
  ["quemado", 3, [2, 2], [1, 10, 1], "nudo", "quemado"],
]) {
  test(`T-NU-03: curioseo completo con Nudo ${estadoInicial} (pp. 101-102)`, () => {
    const bandos = [
      { ...bandosBase[0], participantes: ["Actor.pj", "Actor.aliada"] },
      { id: "nudo", nombre: "Nudo", participantes: [] },
    ];
    let estado = crear({ bandos, curioseo: { nudoUuid: "Item.nudo", estadoInicial } });
    assert.equal(estado.tipoRival, "humanos");
    assert.equal(estado.rondasPrevistas, rondas);
    for (const parte of impactosPj) {
      const dados = d6(...valoresNudo);
      estado = abrir(estado, ["pj", "aliada"]);
      estado = actuar(estado, "pj", parte);
      estado = actuar(estado, "aliada", 0, { bando: "pj" });
      estado = cerrarRonda(estado, { rng: dados.rng });
      dados.comprobar();
    }
    assert.equal(estado.terminado, true);
    assert.equal(estado.ganador, ganador);
    assert.equal(trasCurioseo(estado), estadoTras);
  });
}

test("T-NU-03: Entornado 1-1 queda para la DJ y puede reanudarse sin volver a tirar (p. 101)", () => {
  const bandos = [bandosBase[0], { id: "nudo", nombre: "Nudo", participantes: [] }];
  const inicial = crear({ bandos, curioseo: { nudoUuid: "Item.nudo", estadoInicial: "entornado" } });
  const primerImpacto = d6(2, 2);
  const segunda = cerrarRonda(actuar(abrir(inicial, ["pj"]), "pj", 5), { rng: primerImpacto.rng });
  primerImpacto.comprobar();
  const lista = actuar(abrir(segunda, ["pj"]), "pj", 2);
  const segundoImpacto = d6(3, 3);
  let impactoNudo;
  assert.throws(() => cerrarRonda(lista, { rng: segundoImpacto.rng }), error => {
    assert.deepEqual(error.candidatos, ["pj", "nudo"]);
    assert.equal(error.clave, "CT.Avisos.EmpateVictoria");
    assert.equal(error.impactoNudo, 6);
    impactoNudo = error.impactoNudo;
    return true;
  });
  segundoImpacto.comprobar();
  assert.deepEqual(lista.victorias, { pj: 1, nudo: 0 });
  const final = cerrarRonda(lista, { ganadorPrincipal: "pj", impactoNudo, rng: d6().rng });
  assert.equal(final.ganador, "pj");
  assert.equal(final.ganadorSecundario, "nudo");
});

test("Los tres avisos que requieren intervención de la DJ tienen texto en castellano", () => {
  const { CT: { Avisos } } = JSON.parse(readFileSync(new URL("../lang/es.json", import.meta.url), "utf8"));
  for (const clave of ["EmpateEliminacion", "EmpateVictoria", "ConflictoSinBandosEnPie"]) {
    assert.equal(typeof Avisos[clave], "string");
    assert.ok(Avisos[clave].trim());
  }
});
