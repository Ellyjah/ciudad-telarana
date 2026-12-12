import assert from "node:assert/strict";
import test from "node:test";
import {
  cruzaCero, curacion, dificultadHemorragia, estadoVida, recuperacionDiaria, resultadoTerapia, terapia,
  tiradaHorror, trasCruzarCero,
} from "../module/rules/salud.mjs";
import { tirar } from "../module/rules/impacto.mjs";
import { dadosFijos } from "./fixtures/dados.mjs";

const d10 = (...valores) => dadosFijos(...valores.map(valor => [10, valor]));

function horrorConDados(opciones, ...valores) {
  const dados = d10(...valores);
  const resultado = tiradaHorror(opciones, dados.rng);
  dados.comprobar();
  return resultado;
}

test("T-SA-01: Vida de Moha y umbrales de inhabilitación y muerte (p. 87, D4)", () => {
  for (const [vida, fisico, estado] of [
    [9, 5, "normal"], [0, 5, "inhabilitado"], [9 - 13, 5, "inhabilitado"],
    [-5, 5, "muerto"], [-6, 5, "muerto"], [null, 5, "normal"], [0, null, "inhabilitado"],
  ]) assert.equal(estadoVida(vida, fisico), estado);
});

test("T-SA-02: dificultad de hemorragia con la peor herida (p. 87)", () => {
  assert.equal(dificultadHemorragia(13), 23);
});

test("T-SA-03: recuperación diaria y curación adicional contra la Vida actual (p. 88)", () => {
  assert.equal(recuperacionDiaria(), 1);
  assert.equal(recuperacionDiaria(true), 2);
  const exito = dadosFijos([10, 3], [10, 4], [10, 6], [6, 6]);
  const curado = curacion({ puntuacion: 6, vida: 10 }, exito.rng);
  assert.equal(curado.resultado.dificultad, 10);
  assert.equal(curado.resultado.exito, true);
  assert.equal(curado.recuperacion, 6);
  exito.comprobar();
  const fallo = d10(3, 4, 6);
  assert.equal(curacion({ puntuacion: 6, vida: 11 }, fallo.rng).recuperacion, 0);
  fallo.comprobar();
  const vidaNegativa = dadosFijos([10, 3], [10, 4], [10, 6], [6, 2]);
  assert.equal(curacion({ puntuacion: 6, vida: -4 }, vidaNegativa.rng).recuperacion, 2);
  vidaNegativa.comprobar();
});

test("T-SA-04: el Horror debe superar Defensa mental y Valiente lo dificulta (p. 89, D20/D21)", () => {
  const opciones = { horror: 10, defensaMental: 15 };
  const empate = horrorConDados(opciones, 2, 5, 8);
  assert.equal(empate.exito, false);
  assert.equal(empate.comparacion, "superar");
  assert.equal(empate.total, 15);
  assert.equal(horrorConDados(opciones, 2, 6, 8).exito, true);
  const valiente = horrorConDados({ ...opciones, valiente: true }, 2, 6, 8);
  assert.equal(valiente.objetivo, "bajo");
  assert.equal(valiente.exito, false);
  const condiciones = [{ fuente: "dj", tipo: "ventaja" }];
  assert.equal(horrorConDados({ ...opciones, condiciones, valiente: true }, 2, 6, 8).objetivo, "medio");
});

test("T-SA-04: modo pjTira, ejemplo voluntario de p. 90 y ventaja de Valiente", () => {
  const opciones = { modo: "pjTira", puntuacionPj: 7 + 4, horror: 23 };
  const fallo = horrorConDados(opciones, 4, 8, 9);
  assert.equal(fallo.total, 19);
  assert.equal(fallo.exito, false);
  const impacto = dadosFijos([6, 2], [6, 1]);
  assert.equal(tirar("2d6+1", 0, impacto.rng).total, 4);
  impacto.comprobar();
  const valiente = horrorConDados({ ...opciones, horror: 18, valiente: true }, 4, 6, 8);
  assert.equal(valiente.objetivo, "alto");
  assert.equal(valiente.exito, true);
  const conDefensa = horrorConDados({ horror: 23, defensaMental: 16, modo: "pjTira" }, 4, 8, 9);
  assert.deepEqual(conDefensa, fallo);
  assert.throws(() => tiradaHorror({ horror: 10, modo: "pjTira" }, d10().rng), TypeError);
});

test("T-SA-05: solo se cuentan los cruces desde un valor positivo (pp. 90-91, D4/D7)", () => {
  for (const [antes, despues, esperado] of [
    [5, 1, false], [1, 0, true], [2, -1, true], [0, -1, false], [-1, -3, false],
    [0, 3, false], [null, -1, false], [2, null, false],
  ]) assert.equal(cruzaCero(antes, despues), esperado);
  assert.deepEqual(trasCruzarCero(0), { veces: 1, trastorno: true, perdido: false });
  assert.deepEqual(trasCruzarCero(1), { veces: 2, trastorno: true, perdido: false });
  assert.deepEqual(trasCruzarCero(2), { veces: 3, trastorno: false, perdido: true });
  assert.deepEqual(trasCruzarCero(3), { veces: 3, trastorno: false, perdido: true });
});

test("T-SA-06: terapia 14 contra Voluntad 11, empate y crítico (pp. 91 y 157)", () => {
  const dados = d10(3, 6, 7);
  const { resultado, recuperacion } = terapia({ puntuacion: 8, voluntad: 11 }, dados.rng);
  dados.comprobar();
  assert.equal(resultado.total, 14);
  assert.equal(recuperacion, 2);
  const empate = d10(1, 3, 6);
  assert.equal(terapia({ puntuacion: 8, voluntad: 11 }, empate.rng).recuperacion, 0); // M-32: igualar no basta
  empate.comprobar();
  const critico = d10(2, 8, 9);
  assert.equal(terapia({ puntuacion: 13, voluntad: 11 }, critico.rng).recuperacion, 3);
  critico.comprobar();
  assert.equal(resultadoTerapia({ exito: false, critico: false }), 0);
});
