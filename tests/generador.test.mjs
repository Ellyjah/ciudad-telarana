import assert from "node:assert/strict";
import test from "node:test";
import { datosIniciales, sistemaDesdeDatos, textoAHtml, validar } from "../module/generador/datos.mjs";

/** PJ completo y válido: 25 puntos y el reparto de la p. 67 (13 habilidades). */
function pjValido() {
  const d = datosIniciales();
  Object.assign(d, { nombre: "Alex", concepto: "Periodista en paro", virtud: "veloz" });
  Object.assign(d.atributos, { fisico: 5, destreza: 7, inteligencia: 6, percepcion: 7 });
  Object.assign(d.niveles, {
    documentacion: 6, noticias: 5, callejeo: 5, advertir: 4, artes: 4, conviccion: 3, informatica: 3,
    atletismo: 2, sigilo: 2, comercio: 2, conducir: 1, leyes: 1, salud: 1
  });
  d.especialidades.artes = ["Fotografía", "Pintura"];
  d.especialidades.atletismo = ["Correr"];
  return d;
}

test("CT-24: un PJ completo según pp. 66-72 pasa la validación", () => {
  const r = validar(pjValido());
  assert.equal(r.ok, true, JSON.stringify(r.errores));
  assert.equal(r.derivados.vida.max, 20);
  assert.equal(r.derivados.voluntad.max, 24);
});

test("CT-24: cada paso bloquea con su error", () => {
  const d = pjValido();
  d.nombre = " ";
  d.atributos.fisico = 6; // 26 puntos
  d.niveles.leyes = 0; // falta una de nivel 1
  d.especialidades.artes.push("Escultura"); // 3 con nivel 4
  d.virtud = null;
  const r = validar(d);
  assert.equal(r.ok, false);
  for (const paso of ["datos", "atributos", "reparto", "especialidades", "virtud"]) assert.ok(r.errores[paso].length, paso);
  assert.deepEqual(r.errores.nudos, []);
});

test("CT-24: un atributo bajo 3 es aviso, no error (p. 66)", () => {
  const d = pjValido();
  Object.assign(d.atributos, { fisico: 2, destreza: 8, inteligencia: 8, percepcion: 7 });
  const r = validar(d);
  assert.equal(r.ok, true);
  assert.equal(r.avisos.atributos[0].clave, "CT.Avisos.AtributoBajo");
});

test("CT-24: Versátil cambia el reparto y Ciencia Torcida exige Vidente (pp. 72, 113)", () => {
  const d = pjValido();
  d.virtud = "versatil";
  assert.ok(validar(d).errores.reparto.length);
  Object.assign(d.niveles, { cuerpoACuerpo: 2, humanidades: 1 });
  assert.deepEqual(validar(d).errores.reparto, []);

  const c = pjValido();
  Object.assign(c.niveles, { salud: 0, cienciaTorcida: 1 });
  c.especialidades.cienciaTorcida = ["telon"];
  assert.ok(validar(c).errores.especialidades.length);
  c.virtud = "vidente";
  assert.equal(validar(c).ok, true);
});

test("CT-24: virtud ocupada, Virtuoso sin habilidad, Nudos y Reflejo con Crisálida", () => {
  const d = pjValido();
  assert.ok(validar(d, { virtudesOcupadas: ["veloz"] }).errores.virtud.length);
  d.virtud = "virtuoso";
  assert.ok(validar(d).errores.virtud.length);
  d.habilidadElegida = "artes";
  assert.deepEqual(validar(d).errores.virtud, []);

  d.crisalida = "Actor.cris";
  assert.ok(validar(d).errores.nudos.length);
  d.nudos = [{ nombre: "La azotea", ubicacion: "", descripcion: "" }, { nombre: "El bar de Lola", ubicacion: "", descripcion: "" }];
  assert.deepEqual(validar(d).errores.nudos, []);
  assert.ok(validar(d, { necesitaReflejo: true }).errores.nudos.length);
});

test("CT-24: el sistema creado guarda niveles, especialidades y texto como HTML escapado", () => {
  const d = pjValido();
  d.equipoPersonal = "Grabadora\n<script>";
  d.especialidades.leyes = ["no cuenta"]; // sin asterisco, nivel 1: se guarda tal cual; derivados avisa
  const s = sistemaDesdeDatos(d);
  assert.equal(s.habilidades.documentacion.nivel, 6);
  assert.equal(s.habilidades.cuerpoACuerpo.nivel, 0);
  assert.deepEqual(s.habilidades.artes.especialidades, ["Fotografía", "Pintura"]);
  assert.equal(s.equipoPersonal, "<p>Grabadora</p><p>&lt;script&gt;</p>");
  assert.equal(textoAHtml(""), "");
});
