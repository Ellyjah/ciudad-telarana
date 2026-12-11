import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CT } from "../module/config.mjs";
import {
  ATRIBUTOS, CATEGORIAS_ARMA, CATEGORIAS_PNJ, ESTADOS_NUDO, FORMAS, FORMULA_IMPACTO, HABILIDADES,
  PODERES, RECUPERACIONES, TIPOS_DIFICULTAD_PODER, TIPOS_RIVAL, VIRTUDES,
} from "../module/data/claves.mjs";

const traducciones = JSON.parse(readFileSync(new URL("../lang/es.json", import.meta.url), "utf8"));
const buscarTexto = ruta => ruta.split(".").reduce((grupo, clave) => grupo?.[clave], traducciones);

function comprobarEtiqueta(ruta) {
  const texto = buscarTexto(ruta);
  assert.ok(typeof texto === "string" && texto.trim(), `Traducción ausente: ${ruta}`);
}

test("CT-12: páginas, claves únicas y traducciones para todas las tablas y catálogos", () => {
  for (const [grupo, { pagina, filas }] of Object.entries(CT.tablas)) {
    assert.ok(Number.isInteger(pagina) && pagina > 0, grupo);
    assert.equal(new Set(filas.map(({ clave }) => clave)).size, filas.length, grupo);
    for (const { etiqueta, formula } of filas) {
      comprobarEtiqueta(etiqueta);
      if (formula) assert.match(formula, FORMULA_IMPACTO);
    }
  }
  for (const catalogo of [CT.atributos, CT.habilidades, CT.virtudes, CT.categoriasPnj, CT.formasCienciaOscura, CT.poderes]) {
    for (const { pagina, etiqueta } of Object.values(catalogo)) {
      assert.ok(Number.isInteger(pagina) && pagina > 0, etiqueta);
      comprobarEtiqueta(etiqueta);
    }
  }
  for (const { abreviatura } of Object.values(CT.atributos)) comprobarEtiqueta(abreviatura);
  for (const [clave, { especialidades = [] }] of Object.entries(CT.habilidades)) {
    const grupo = clave === "cienciaTorcida" ? "Poder" : "Especialidad";
    for (const especialidad of especialidades) comprobarEtiqueta(`CT.${grupo}.${especialidad}`);
  }
  for (const [grupo, filas] of [["EjemploArma", CT.tablas.armas.filas], ["EjemploHorror", CT.tablas.horror.filas]]) {
    for (const { ejemplos } of filas) {
      for (const ejemplo of ejemplos) comprobarEtiqueta(`CT.${grupo}.${ejemplo}`);
    }
  }
  assert.equal(traducciones.TYPES.Actor.pj, "Persona Jodida");
  comprobarEtiqueta("CT.Avisos.SoloUnaVirtud");
});

test("CT-12: las claves, las especialidades y las fórmulas coinciden con CT-15", () => {
  const mismasClaves = (objeto, claves) => assert.deepEqual(Object.keys(objeto).sort(), [...claves].sort());
  mismasClaves(CT.atributos, ATRIBUTOS);
  mismasClaves(CT.habilidades, Object.keys(HABILIDADES));
  mismasClaves(CT.virtudes, VIRTUDES);
  mismasClaves(CT.categoriasPnj, CATEGORIAS_PNJ);
  mismasClaves(CT.poderes, PODERES);
  mismasClaves(CT.formasCienciaOscura, FORMAS);
  assert.deepEqual(CT.tablas.tipoRival.filas.map(({ clave }) => clave), TIPOS_RIVAL);
  assert.deepEqual(CT.tablas.armas.filas.map(({ clave }) => clave), CATEGORIAS_ARMA);
  assert.deepEqual(CT.tablas.curioseo.filas.map(({ clave }) => clave), ESTADOS_NUDO);
  for (const [clave, { atributo, especialidades }] of Object.entries(CT.habilidades)) {
    assert.equal(atributo, HABILIDADES[clave].atributo, clave);
    assert.equal(Array.isArray(especialidades), HABILIDADES[clave].especialidades, clave);
  }
  for (const [clave, { tipoRival }] of Object.entries(CT.categoriasPnj)) {
    assert.ok(TIPOS_RIVAL.includes(tipoRival), clave);
  }
  assert.equal(CT.categoriasPnj.sectario.tipoRival, "humanos");
  assert.equal(CT.categoriasPnj.emisario.tipoRival, "centinelasEmisarios");
  for (const { recupera, efectos } of Object.values(CT.poderes)) {
    const recuperaciones = typeof recupera === "string" ? [recupera] : Object.values(recupera);
    assert.ok(recuperaciones.every(clave => RECUPERACIONES.includes(clave)));
    assert.ok(efectos.every(({ dificultad }) => TIPOS_DIFICULTAD_PODER.includes(dificultad.tipo)));
  }
});

test("CT-12: dificultades, riesgo y distancia (pp. 79 y 85)", () => {
  const { dificultad, riesgo, distancia } = CT.tablas;
  assert.equal(dificultad.pagina, 79);
  assert.deepEqual(dificultad.filas.map(({ dificultad }) => dificultad), [10, 15, 18, 20, 25, 30]);
  assert.equal(distancia.pagina, 85);
  assert.deepEqual(distancia.filas.map(({ dificultad }) => dificultad), [10, 15, 20, 25]);
  assert.equal(riesgo.pagina, 85);
  assert.deepEqual(riesgo.filas.map(({ formula }) => formula), ["1d6", "1d6+2", "2d6+1", "3d6"]);
});

test("CT-12: filas ordenadas de armas, progresión y Horror (pp. 86, 88 y 90)", () => {
  const { armas, progresion, horror } = CT.tablas;
  assert.equal(armas.pagina, 86);
  assert.deepEqual(armas.filas.map(({ formula }) => formula), ["1d6", "1d6+1", "1d6+2", "2d6", "2d6+2", "3d6"]);
  assert.equal(progresion.pagina, 88);
  assert.deepEqual(progresion.filas.map(({ maximo, formula }) => [maximo, formula]), [
    [5, "1d6"], [10, "1d6+2"], [15, "2d6"], [20, "2d6+2"],
  ]);
  assert.equal(horror.pagina, 90);
  assert.deepEqual(horror.filas.map(({ horror, formula }) => [horror, formula]), [
    [5, "1d6"], [10, "1d6+2"], [15, "2d6"], [20, "2d6+2"],
  ]);
});

test("CT-12: rivales en orden y cuatro estados de curioseo (pp. 96-97 y 101)", () => {
  const { tipoRival, curioseo } = CT.tablas;
  assert.equal(tipoRival.pagina, 96);
  assert.equal(tipoRival.paginaFin, 97);
  assert.deepEqual(tipoRival.filas.map(({ clave, rondas }) => [clave, rondas]), [
    ["humanos", 2], ["esperpentos", 2], ["bestias", 2], ["centinelasEmisarios", 3],
    ["principes", 4], ["monarcas", 5], ["pj", null],
  ]);
  assert.deepEqual(tipoRival.filas[5].paraGanar, { pj: 4, rival: 2 });
  assert.equal(curioseo.pagina, 101);
  assert.deepEqual(curioseo.filas.map(({ dificultad, impacto, porPj, rondas, paraGanar }) =>
    [dificultad, impacto, porPj, rondas, paraGanar]), [
    [10, "1d6+2", false, 2, "siempre"], [15, "2d6", false, 2, 1],
    [20, "1d6", true, 3, 2], [25, "1d6+2", true, 3, 2],
  ]);
});

test("CT-12: creación, pérdidas por trastorno y claves de Ciencia", () => {
  assert.equal(Object.keys(CT.atributos).length, 4);
  assert.equal(Object.keys(CT.habilidades).length, 19);
  assert.equal(Object.keys(CT.virtudes).length, 10);
  assert.deepEqual(CT.pnj, { pagina: 125, defensaFisica: 14, defensaMental: 14, iniciativa: 14, vida: 18, voluntad: 16 });
  assert.deepEqual(CT.cienciaTorcida.especialidades.general.niveles, [1, 4, 8]);
  assert.deepEqual(CT.cienciaTorcida.especialidades.cadaTres, { pagina: 113, nivelMinimo: 1, intervalo: 3 });
  assert.deepEqual(CT.tablas.reparto.filas.map(({ nivel, cantidad }) => [nivel, cantidad]), [
    [6, 1], [5, 2], [4, 2], [3, 2], [2, 3], [1, 3],
  ]);
  assert.deepEqual(CT.habilidades.atletismo.especialidades, []);
  assert.deepEqual(CT.habilidades.cienciaTorcida.especialidades, Object.keys(CT.poderes));
  assert.equal(CT.tablas.perdidasTrastorno.filas.length, 6);
  assert.deepEqual(Object.values(CT.poderes).map(({ pagina }) => pagina), [114, 115, 116, 117, 118, 119, 120, 121]);
  assert.deepEqual(Object.values(CT.poderes).map(({ efectos }) => efectos.length), [4, 4, 3, 4, 4, 5, 4, 4]);
  assert.equal(Object.values(CT.formasCienciaOscura).reduce((total, { rituales }) => total + rituales, 0), 18);
  assert.deepEqual(CT.poderes.transformacion.efectos[1].dificultad, { tipo: "numero", valor: 10, valorAjeno: 20 });
  assert.equal(CT.poderes.transparencia.efectos[3].dificultad.tipo, "mayorDefensaHorror");
});
