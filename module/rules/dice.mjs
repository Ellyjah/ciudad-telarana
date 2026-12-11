/** Tiradas de acción de Ciudad Telaraña (pp. 79-83). */
import { CT } from "../config.mjs";

const { accion, apuesta: costes, dadoObjetivo: { indices }, pifia: umbralPifia } = CT.tiradas;

export function lanzarDado(caras, rng = caras => Math.floor(Math.random() * caras) + 1) {
  const valor = rng(caras);
  if (!Number.isInteger(valor) || valor < 1 || valor > caras) {
    throw new RangeError("El generador devolvió un resultado fuera del dado.");
  }
  return valor;
}

function condicionesPorFuente(condiciones) {
  const fuentes = new Map();
  for (const { fuente, tipo } of condiciones) {
    if (!fuente || (tipo !== "ventaja" && tipo !== "desventaja")) {
      throw new TypeError("Cada condición necesita una fuente y un tipo de ventaja válido.");
    }
    if (fuentes.has(fuente) && fuentes.get(fuente) !== tipo) {
      throw new RangeError("Una fuente de condiciones no puede dar ventaja y desventaja a la vez.");
    }
    fuentes.set(fuente, tipo);
  }
  return Array.from(fuentes, ([fuente, tipo]) => ({ fuente, tipo }));
}

function contarCondiciones(condiciones) {
  const diferencia = condiciones.reduce((total, { tipo }) => total + (tipo === "ventaja" ? 1 : -1), 0);
  if (diferencia === 0) return "medio";
  return diferencia > 0 ? "alto" : "bajo";
}

export function dadoObjetivo(condiciones = []) {
  return contarCondiciones(condicionesPorFuente(condiciones));
}

export function tirada1o3d10(rng) {
  return Array.from({ length: accion.dados }, () => lanzarDado(accion.caras, rng)).sort((a, b) => a - b);
}

/** Los dados se reciben ordenados de menor a mayor, como los devuelve tirada1o3d10. */
export function esPifia(dados, objetivo) {
  const indice = indices[objetivo];
  if (dados[indice] !== umbralPifia.objetivo) return false;
  // Si el más alto es 1, los tres son 1 (D1).
  return objetivo === "alto" || dados[indice + 1] <= umbralPifia.siguienteMaximo;
}

export function costeApuesta({ critico, pifia }) {
  return critico || pifia ? costes.especial : costes.normal;
}

export function resolver({
  puntuacion, dificultad, comparacion = "igualar", condiciones = [], apuesta = false,
}, rng) {
  if (!Number.isSafeInteger(puntuacion) || !Number.isSafeInteger(dificultad)) {
    throw new TypeError("La puntuación y la dificultad deben ser enteras.");
  }
  if (comparacion !== "igualar" && comparacion !== "superar") {
    throw new RangeError("La comparación debe ser «igualar» o «superar».");
  }
  const condicionesAplicadas = condicionesPorFuente(apuesta
    ? [...condiciones, { fuente: "apuestaVoluntad", tipo: "ventaja" }]
    : condiciones);
  const objetivo = contarCondiciones(condicionesAplicadas);
  const lanzamientos = [];
  const valores = [];
  let valor;
  do {
    const lanzamiento = tirada1o3d10(rng);
    valor = lanzamiento[indices[objetivo]];
    lanzamientos.push(lanzamiento);
    valores.push(valor);
  } while (valor === accion.caras);

  const dados = valores.reduce((total, valor) => total + valor, 0);
  const total = dados + puntuacion;
  const margen = total - dificultad;
  const pifia = esPifia(lanzamientos[0], objetivo);
  const exito = !pifia && (comparacion === "superar" ? margen > 0 : margen >= 0);
  const critico = exito && margen >= accion.margenCritico;
  return {
    lanzamientos, objetivo, valores, dados, puntuacion, total, dificultad, comparacion,
    exito, critico, pifia, margen, condiciones: condicionesAplicadas, apuesta,
    costeApuesta: apuesta ? costeApuesta({ critico, pifia }) : 0,
  };
}
