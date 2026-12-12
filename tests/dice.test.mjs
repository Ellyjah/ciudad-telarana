import assert from "node:assert/strict";
import test from "node:test";
import { costeApuesta, dadoObjetivo, esPifia, resolver, tirada1o3d10 } from "../module/rules/dice.mjs";
import { dadosFijos } from "./fixtures/dados.mjs";

const d10 = (...valores) => dadosFijos(...valores.map(valor => [10, valor]));
const ventaja = fuente => ({ fuente, tipo: "ventaja" });
const desventaja = fuente => ({ fuente, tipo: "desventaja" });

function resolverConDados(opciones, ...valores) {
  const dados = d10(...valores);
  const resultado = resolver(opciones, dados.rng);
  dados.comprobar();
  return resultado;
}

test("T-TI-01: orden numérico y dado medio incluso con iguales (p. 80)", () => {
  for (const [entrada, esperados] of [
    [[7, 3, 5], [3, 5, 7]], [[3, 7, 3], [3, 3, 7]], [[5, 3, 5], [3, 5, 5]], [[10, 2, 1], [1, 2, 10]],
  ]) {
    const dados = d10(...entrada);
    assert.deepEqual(tirada1o3d10(dados.rng), esperados);
    dados.comprobar();
    assert.deepEqual(resolverConDados({ puntuacion: 0, dificultad: 10 }, ...entrada).valores, [esperados[1]]);
  }
});

test("T-TI-02 y T-IM-04: Sigilo 16 contra 18 y empate según D20 (pp. 80 y 85)", () => {
  const sigilo = resolverConDados({ puntuacion: 7 + 3, dificultad: 18 }, 1, 6, 7);
  assert.equal(sigilo.total, 16);
  assert.equal(sigilo.exito, false);
  assert.equal(sigilo.margen, -2);
  const puntoJusto = { puntuacion: 9, dificultad: 15 };
  assert.equal(resolverConDados(puntoJusto, 1, 6, 7).exito, true);
  assert.equal(resolverConDados({ ...puntoJusto, comparacion: "superar" }, 1, 6, 7).exito, false);
  assert.equal(resolverConDados({ ...puntoJusto, comparacion: "superar" }, 1, 7, 9).exito, true);
});

test("T-TI-03: ventaja en la alcantarilla, mayorías y empate por fuentes (p. 81, D15)", () => {
  const apoyo = ventaja("apoyo");
  const dj = ventaja("dj");
  const ciencia = desventaja("ciencia");
  assert.equal(dadoObjetivo([]), "medio");
  assert.equal(dadoObjetivo([dj, apoyo, ciencia]), "alto");
  assert.equal(dadoObjetivo([apoyo, ciencia, desventaja("entorpecido")]), "bajo");
  assert.equal(dadoObjetivo([apoyo, ciencia]), "medio");
  assert.equal(dadoObjetivo([apoyo, apoyo, ciencia]), "medio");
  assert.throws(() => dadoObjetivo([apoyo, desventaja("apoyo")]), RangeError);
  assert.deepEqual(resolverConDados({ puntuacion: 3, dificultad: 10, condiciones: [dj] }, 4, 6, 9).valores, [9]);
});

test("T-TI-04: las explosiones conservan posición y suman la puntuación una vez (p. 82)", () => {
  const opciones = { puntuacion: 10, dificultad: 18 };
  const resultado = resolverConDados(opciones, 3, 10, 10, 8, 10, 10, 1, 2, 10);
  assert.deepEqual(resultado, {
    lanzamientos: [[3, 10, 10], [8, 10, 10], [1, 2, 10]], objetivo: "medio", valores: [10, 10, 2],
    dados: 22, puntuacion: 10, total: 32, dificultad: 18, comparacion: "igualar",
    exito: true, critico: true, pifia: false, margen: 14, condiciones: [], apuesta: false, costeApuesta: 0,
  });
  const alta = resolverConDados({ ...opciones, condiciones: [ventaja("dj")] }, 1, 2, 10, 1, 1, 8);
  assert.deepEqual(alta.valores, [10, 8]);
  const altaDoble = resolverConDados({ ...opciones, condiciones: [ventaja("dj")] }, 1, 2, 10, 3, 10, 5, 1, 1, 8);
  assert.deepEqual(altaDoble.valores, [10, 10, 8]);
  const baja = resolverConDados({ ...opciones, condiciones: [desventaja("dj")] }, 10, 10, 10, 1, 2, 3);
  assert.deepEqual(baja.valores, [10, 1]);
  assert.equal(baja.pifia, false);
  const bajaDoble = resolverConDados({ ...opciones, condiciones: [desventaja("dj")] }, 10, 10, 10, 10, 10, 10, 2, 7, 9);
  assert.deepEqual(bajaDoble.valores, [10, 10, 2]);
});

test("T-TI-05: el margen crítico empieza en 10 exactos (p. 82)", () => {
  assert.equal(resolverConDados({ puntuacion: 19, dificultad: 18 }, 3, 8, 10).critico, false);
  assert.equal(resolverConDados({ puntuacion: 19, dificultad: 18 }, 3, 9, 10).critico, true);
});

test("T-TI-06: límites de pifia y dado alto de D1 (pp. 82-83)", () => {
  for (const [dados, objetivo, pifia] of [
    [[1, 1, 4], "medio", true], [[1, 1, 5], "medio", true], [[1, 1, 7], "medio", false],
    [[1, 3, 9], "bajo", true], [[1, 5, 9], "bajo", true], [[1, 6, 9], "bajo", false],
    [[1, 1, 1], "alto", true], [[1, 1, 2], "alto", false],
  ]) assert.equal(esPifia(dados, objetivo), pifia);
  const opciones = { puntuacion: 20, dificultad: 10 };
  const fallo = resolverConDados(opciones, 1, 1, 5);
  assert.equal(fallo.pifia, true);
  assert.equal(fallo.exito, false);
  assert.equal(fallo.critico, false);
  assert.equal(resolverConDados(opciones, 1, 1, 7).exito, true);
});

test("T-TI-07: una ventaja de apuesta y coste normal, crítico o pifia (p. 83)", () => {
  const opciones = { puntuacion: 4, dificultad: 10, apuesta: true };
  const exito = resolverConDados(opciones, 1, 4, 6);
  assert.equal(exito.objetivo, "alto");
  assert.equal(exito.exito, true);
  assert.equal(exito.costeApuesta, 1);
  assert.deepEqual(exito.condiciones, [ventaja("apuestaVoluntad")]);
  const empate = resolverConDados({ ...opciones, condiciones: [desventaja("ciencia")] }, 1, 4, 6);
  assert.equal(empate.objetivo, "medio");
  assert.equal(empate.exito, false);
  assert.equal(empate.costeApuesta, 1);
  const critico = resolverConDados({ ...opciones, puntuacion: 14 }, 1, 4, 6);
  const pifia = resolverConDados(opciones, 1, 1, 1);
  assert.equal(critico.costeApuesta, 3);
  assert.equal(pifia.costeApuesta, 3);
  assert.equal(costeApuesta(critico), 3);
  assert.equal(costeApuesta(pifia), 3);
  assert.equal(resolverConDados({ ...opciones, apuesta: false }, 1, 1, 1).costeApuesta, 0);
});

test("Un dado inyectado fuera de rango falla de inmediato", () => {
  assert.throws(() => tirada1o3d10(() => 11), RangeError);
});

test("H20: condiciones sin fuente o con un tipo inventado se rechazan", () => {
  assert.throws(() => dadoObjetivo([{ tipo: "ventaja" }]), TypeError);
  assert.throws(() => dadoObjetivo([{ fuente: "dj", tipo: "doble" }]), TypeError);
  assert.throws(() => resolver({ puntuacion: 5, dificultad: 10, condiciones: [{ fuente: "dj", tipo: "alto" }] }, d10(5, 5, 5).rng), TypeError);
});

test("H20: una comparación que no es igualar ni superar se rechaza", () => {
  assert.throws(() => resolver({ puntuacion: 5, dificultad: 10, comparacion: "mayor" }, d10(5, 5, 5).rng), RangeError);
  assert.throws(() => resolver({ puntuacion: 5.5, dificultad: 10 }, d10(5, 5, 5).rng), TypeError);
});
