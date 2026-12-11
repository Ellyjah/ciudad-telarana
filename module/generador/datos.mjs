/**
 * Ciudad Telaraña: datos y validación del generador de personajes (CT-24, CONTRATOS 7.1). Sin Foundry.
 * La validación usa solo personaje.mjs, sin reglas propias. La reutiliza el cliente de la DJ al crear por socket (CT-25).
 */
import { ATRIBUTOS, HABILIDADES, VIRTUDES } from "../data/claves.mjs";
import { CT } from "../config.mjs";
import { derivados, validarAtributos, validarReparto } from "../rules/personaje.mjs";

/** CT-60: la virtud va antes del reparto (Versátil cambia los huecos y Vidente las especialidades): así no hay que volver atrás. */
export const PASOS = ["datos", "atributos", "virtud", "reparto", "especialidades", "nudos", "equipo"];

const nudoVacio = () => ({ nombre: "", ubicacion: "", descripcion: "" });

export function datosIniciales() {
  return {
    nombre: "", concepto: "", ocupacion: "", descripcion: "",
    atributos: Object.fromEntries(ATRIBUTOS.map((k) => [k, null])),
    niveles: Object.fromEntries(Object.keys(HABILIDADES).map((k) => [k, 0])),
    especialidades: Object.fromEntries(Object.keys(HABILIDADES).map((k) => [k, []])),
    virtud: null, habilidadElegida: null,
    crisalida: null,
    nudos: Array.from({ length: CT.personaje.nudosPersonales }, nudoVacio),
    reflejo: nudoVacio(),
    equipoPersonal: "", equipacion: ""
  };
}

const escapar = (texto) => texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Texto plano del generador → HTML de párrafos para los campos HTMLField. */
export function textoAHtml(texto) {
  return (texto ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p>${escapar(l)}</p>`).join("");
}

/** El `system` del PJ que se creará (sin Vida ni Voluntad: se ponen al máximo después de crear). */
export function sistemaDesdeDatos(datos) {
  return {
    concepto: datos.concepto.trim(),
    ocupacion: datos.ocupacion.trim(),
    descripcion: textoAHtml(datos.descripcion),
    equipoPersonal: textoAHtml(datos.equipoPersonal),
    equipacion: datos.equipacion.trim(),
    atributos: Object.fromEntries(ATRIBUTOS.map((k) => [k, { valor: datos.atributos[k] }])),
    habilidades: Object.fromEntries(Object.keys(HABILIDADES).map((k) => [k, {
      nivel: datos.niveles[k], especialidades: datos.niveles[k] > 0 ? datos.especialidades[k] : []
    }]))
  };
}

const error = (clave, datos = {}) => ({ clave: `CT.Generador.Error.${clave}`, datos });

/**
 * Valida los datos por pasos. Devuelve errores (bloquean) y avisos (no bloquean) por paso, con claves de traducción.
 * @param {object} opciones  ajustes del mundo, virtudes ya ocupadas en la Crisálida y si la mesa necesita el Reflejo.
 */
export function validar(datos, { ajustes = {}, virtudesOcupadas = [], necesitaReflejo = false } = {}) {
  const errores = Object.fromEntries(PASOS.map((p) => [p, []]));
  const avisos = Object.fromEntries(PASOS.map((p) => [p, []]));

  if (!datos.nombre.trim()) errores.datos.push(error("Nombre"));

  const atributos = validarAtributos(datos.atributos);
  for (const a of atributos.avisos) (a.clave === "CT.Avisos.AtributoBajo" ? avisos : errores).atributos.push(a);

  const versatil = datos.virtud === "versatil";
  errores.reparto.push(...validarReparto(datos.niveles, versatil).avisos);

  const virtudes = datos.virtud ? [{ clave: datos.virtud, negativa: false }] : [];
  const calculo = derivados(sistemaDesdeDatos(datos), virtudes, ajustes);
  for (const a of calculo.avisos) {
    if (["CT.Avisos.ExcesoEspecialidades", "CT.Avisos.LimiteHabilidad"].includes(a.clave)) errores.especialidades.push(a);
  }

  if (!datos.virtud || !VIRTUDES.includes(datos.virtud)) errores.virtud.push(error("Virtud"));
  else if (virtudesOcupadas.includes(datos.virtud)) errores.virtud.push(error("VirtudOcupada", { virtud: CT.virtudes[datos.virtud].etiqueta }));
  if (datos.virtud === "virtuoso" && !Object.hasOwn(HABILIDADES, datos.habilidadElegida ?? "")) errores.virtud.push(error("HabilidadVirtuoso"));

  if (datos.crisalida) {
    if (datos.nudos.some((n) => !n.nombre.trim())) errores.nudos.push(error("NudosPersonales", { cantidad: datos.nudos.length }));
    if (necesitaReflejo && !datos.reflejo.nombre.trim()) errores.nudos.push(error("Reflejo"));
  }

  const ok = PASOS.every((p) => errores[p].length === 0);
  return { ok, errores, avisos, derivados: calculo };
}
