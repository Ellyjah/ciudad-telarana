/** Creación, derivados y experiencia de una PJ (pp. 66-73, 102-103 y 113). */
import { CT } from "../config.mjs";
import { ATRIBUTOS, HABILIDADES, VIRTUDES } from "../data/claves.mjs";
import { estadoVida } from "./salud.mjs";

const { atributos: limites, nivelInicial, versatil } = CT.personaje;
const aviso = (clave, datos = {}) => ({ clave: `CT.Avisos.${clave}`, datos });
const valorAtributo = valor => typeof valor === "object" ? valor?.valor ?? null : valor ?? null;
const nivelHabilidad = valor => typeof valor === "object" ? valor?.nivel ?? nivelInicial : valor ?? nivelInicial;

export function puntuacion(atributo, nivel) {
  return atributo == null || nivel == null ? null : atributo + nivel;
}

export function especialidadesPermitidas(clave, nivel, ajustes = {}) {
  if (!Object.hasOwn(HABILIDADES, clave) || !HABILIDADES[clave].especialidades || !Number.isInteger(nivel)) return 0;
  const ciencia = CT.cienciaTorcida;
  if (clave === "cienciaTorcida" && (ajustes.especialidadesCienciaTorcida ?? ciencia.ajustePorDefecto) === "cadaTres") {
    const { nivelMinimo, intervalo } = ciencia.especialidades.cadaTres;
    return nivel < nivelMinimo ? 0 : nivelMinimo + Math.floor(nivel / intervalo);
  }
  return CT.personaje.especialidades.niveles.filter(umbral => nivel >= umbral).length;
}

export function derivados(system, virtudes = [], ajustes = {}) {
  const atributos = Object.fromEntries(ATRIBUTOS.map(clave => [clave, valorAtributo(system.atributos?.[clave])]));
  const activas = virtudes.filter(({ clave, negativa }) => !negativa && VIRTUDES.includes(clave));
  const esVirtud = clave => activas.some(virtud => virtud.clave === clave);
  const { defensaFisica, defensaMental, iniciativa, vida, voluntad } = CT.personaje.derivados;
  const avisos = [];
  if (Object.values(atributos).every(valor => valor != null)) {
    avisos.push(...validarAtributos(atributos).avisos);
  }
  if (activas.length > 1) avisos.push(aviso("VariasVirtudesPositivas"));

  const habilidades = {};
  const especialidades = {};
  for (const [clave, base] of Object.entries(HABILIDADES)) {
    const datos = system.habilidades?.[clave];
    const nivel = nivelHabilidad(datos);
    const total = puntuacion(atributos[datos?.atributo ?? base.atributo], nivel);
    habilidades[clave] = { puntuacion: total };
    const sinVidente = clave === "cienciaTorcida" && !esVirtud("vidente");
    especialidades[clave] = sinVidente ? 0 : especialidadesPermitidas(clave, nivel, ajustes);
    const limite = CT.experiencia.habilidad.limite;
    const valorLimitado = ajustes.maximoHabilidad === "puntuacion" ? total : nivel;
    if (valorLimitado > limite) {
      avisos.push(aviso("LimiteHabilidad", { habilidad: CT.habilidades[clave].etiqueta, limite, valor: valorLimitado }));
    }
    if ((datos?.especialidades?.length ?? 0) > especialidades[clave]) {
      avisos.push(aviso("ExcesoEspecialidades", { habilidad: CT.habilidades[clave].etiqueta, maximo: especialidades[clave] }));
    }
  }

  // M-30: el cambio de atributo es solo para una tirada (p. 69); los derivados usan el atributo habitual (pp. 71 y 153)
  const derivada = ({ habilidad, bono }) => puntuacion(puntuacion(atributos[HABILIDADES[habilidad].atributo], nivelHabilidad(system.habilidades?.[habilidad])), bono);
  const fisico = atributos[vida.atributo];
  const inteligencia = atributos[voluntad.atributo];
  const bonoVida = esVirtud("vital") ? vida.bonoVital : vida.bono;
  const multiplicadorVoluntad = esVirtud("voluntarioso") ? voluntad.multiplicadorVoluntarioso : voluntad.multiplicador;
  return {
    habilidades,
    defensaFisica: derivada(defensaFisica),
    defensaMental: derivada(defensaMental),
    iniciativa: derivada(iniciativa),
    vida: { max: fisico == null ? null : fisico * vida.multiplicador + bonoVida },
    voluntad: { max: inteligencia == null ? null : inteligencia * multiplicadorVoluntad },
    estadoVida: estadoVida(system.vida?.valor, fisico),
    especialidadesPermitidas: especialidades,
    avisos,
  };
}

export function validarAtributos(atributos) {
  let total = 0;
  let validos = true;
  const avisos = [];
  for (const clave of ATRIBUTOS) {
    const valor = valorAtributo(atributos[clave]);
    const atributo = CT.atributos[clave].etiqueta;
    if (!Number.isInteger(valor) || valor < limites.minimo || valor > limites.maximo) {
      avisos.push(aviso("AtributoFueraDeRango", { atributo, minimo: limites.minimo, maximo: limites.maximo }));
      validos = false;
      continue;
    }
    total += valor;
    if (valor < limites.minimoHabitual) avisos.push(aviso("AtributoBajo", { atributo, minimo: limites.minimoHabitual }));
  }
  if (validos && total !== limites.puntos) {
    avisos.push(aviso("TotalAtributos", { total, puntos: limites.puntos }));
  }
  return { ok: validos && total === limites.puntos, avisos };
}

export function validarReparto(niveles, tieneVersatil = false) {
  const { filas, pasosCienciaTorcida } = CT.tablas.reparto;
  const filasPorNivel = new Map(filas.map((fila, indice) => [fila.nivel, { ...fila, paso: indice + 1 }]));
  const asignados = new Map();
  const avisos = [];
  for (const [clave, dato] of Object.entries(niveles)) {
    const nivel = nivelHabilidad(dato);
    if (nivel === nivelInicial) continue;
    const fila = filasPorNivel.get(nivel);
    if (!fila || !Object.hasOwn(HABILIDADES, clave)) {
      avisos.push(aviso("NivelRepartoInvalido", { habilidad: CT.habilidades[clave]?.etiqueta ?? clave, nivel }));
      continue;
    }
    asignados.set(nivel, (asignados.get(nivel) ?? 0) + 1);
    if (clave === "cienciaTorcida" && !pasosCienciaTorcida.includes(fila.paso)) {
      avisos.push(aviso("PasoCienciaTorcida", { nivel }));
    }
  }
  for (const { nivel, cantidad, paso } of filasPorNivel.values()) {
    const esperado = tieneVersatil && versatil.pasos.includes(paso) ? versatil.habilidadesPorPaso : cantidad;
    const total = asignados.get(nivel) ?? 0;
    if (total !== esperado) avisos.push(aviso("CantidadNivelReparto", { nivel, esperado, total }));
  }
  return { ok: avisos.length === 0, avisos };
}

export function costeSubida(nivelActual) {
  return nivelActual + 1;
}

/** Experiencia de pasar de un nivel a otro, como si se subiera de uno en uno; es la misma al subir que al bajar. */
export function costeNiveles(desde, hasta) {
  let total = 0;
  for (let nivel = Math.min(desde, hasta); nivel < Math.max(desde, hasta); nivel++) total += costeSubida(nivel);
  return total;
}

export function costeVirtud() {
  return CT.experiencia.gastos.virtud;
}
