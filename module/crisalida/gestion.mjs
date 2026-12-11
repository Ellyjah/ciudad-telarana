/** Operaciones de membresía y sesión de una Crisálida (CT-43). */
import { costeComun, mejorar } from "../rules/nudos.mjs";
import { cruzaCero } from "../rules/salud.mjs";

const error = motivo => new Error(`CT.HojaCrisalida.Error.${motivo}`);
const colas = new WeakMap();

export function encolar(crisalida, operacion) {
  const cambio = (colas.get(crisalida) ?? Promise.resolve()).then(operacion);
  colas.set(crisalida, cambio.catch(() => {}));
  return cambio;
}

export async function miembrosDe(crisalida, uuids = crisalida.system.miembros) {
  const actores = await Promise.all([...new Set(uuids)].map(uuid => foundry.utils.fromUuid(uuid).catch(() => null)));
  return actores.filter(actor => actor?.documentName === "Actor" && actor.type === "pj");
}

/** La DJ puede pasar la lista nueva para guardar miembros y permisos en una sola actualización. */
export async function sincronizarPropiedad(crisalida, uuids = crisalida.system.miembros) {
  if (!game.user.isGM || crisalida.type !== "crisalida") throw error("SoloDJ");
  const miembros = await miembrosDe(crisalida, uuids);
  const propiedad = { ...crisalida.ownership };
  for (const usuario of game.users.filter(usuario => !usuario.isGM)) {
    if (miembros.some(pj => pj.testUserPermission(usuario, "OWNER"))) {
      propiedad[usuario.id] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    }
  }
  return crisalida.update({ "system.miembros": [...new Set(uuids)], ownership: propiedad });
}

export function vagabundoDe(pj) {
  return pj.items.find(item => item.type === "virtud" && !item.system.negativa && item.system.clave === "vagabundo");
}

export function puedeMejorar(nudo) {
  return nudo?.type === "nudo" && mejorar(nudo.system.estado) !== nudo.system.estado;
}

/** Aplica cambios relacionados y revierte los anteriores si falla un paso. */
async function aplicarPasos(pasos) {
  const deshacer = [];
  try {
    for (const paso of pasos) deshacer.push(await paso());
  } catch (causa) {
    const fallos = [];
    for (const revertir of deshacer.reverse()) {
      try { await revertir(); }
      catch (fallo) { fallos.push(fallo); }
    }
    if (fallos.length) throw new AggregateError([causa, ...fallos], "CT.HojaCrisalida.Error.Reversion");
    throw causa;
  }
}

function cambiar(documento, ruta, antes, despues) {
  return async () => {
    const valor = () => foundry.utils.getProperty(documento, ruta);
    if (valor() !== antes) throw error("DatosCambiaron");
    await documento.update({ [ruta]: despues });
    if (valor() !== despues) throw error("DatosCambiaron");
    return async () => {
      if (valor() !== despues) throw error("DatosCambiaron");
      await documento.update({ [ruta]: antes });
    };
  };
}

export async function aplicarVagabundo(crisalida, actorUuid, nudoId) {
  if (!crisalida.isOwner) throw error("SinPermiso");
  const pj = (await miembrosDe(crisalida)).find(actor => actor.uuid === actorUuid);
  const virtud = pj && vagabundoDe(pj);
  const nudo = crisalida.items.get(nudoId);
  if (!pj || (!game.user.isGM && !pj.isOwner)) throw error("SinPermiso");
  if (!virtud || virtud.system.usadaSesion || !puedeMejorar(nudo)) throw error("VagabundoNoDisponible");
  await aplicarPasos([
    cambiar(virtud, "system.usadaSesion", false, true),
    cambiar(nudo, "system.estado", nudo.system.estado, mejorar(nudo.system.estado)),
  ]);
}

export async function gastarExperiencia(crisalida, accion, aportaciones, { nudoId, nombre } = {}) {
  if (!game.user.isGM) throw error("SoloDJ");
  const coste = costeComun(accion);
  const miembros = new Map((await miembrosDe(crisalida)).map(actor => [actor.uuid, actor]));
  const vistos = new Set();
  const pasos = [];
  let total = 0;
  for (const { uuid, cantidad } of aportaciones) {
    const pj = miembros.get(uuid);
    if (!pj || vistos.has(uuid) || !Number.isSafeInteger(cantidad) || cantidad < 0 || cantidad > pj.system.experiencia) {
      throw error("RepartoInvalido");
    }
    vistos.add(uuid);
    total += cantidad;
    if (cantidad) pasos.push(cambiar(pj, "system.experiencia", pj.system.experiencia, pj.system.experiencia - cantidad));
  }
  if (total !== coste || pasos.length < 2) throw error("RepartoInvalido");

  if (accion === "mejorar") {
    const nudo = crisalida.items.get(nudoId);
    if (!puedeMejorar(nudo)) throw error("NudoNoMejorable");
    pasos.push(cambiar(nudo, "system.estado", nudo.system.estado, mejorar(nudo.system.estado)));
  } else {
    const nombreNudo = nombre?.trim();
    if (!nombreNudo) throw error("FaltaNombre");
    pasos.push(async () => {
      const [nudo] = await crisalida.createEmbeddedDocuments("Item", [{
        type: "nudo", name: nombreNudo, system: { tipo: "comun", estado: "abierto", pendiente: true },
      }]);
      if (!nudo) throw error("NoCreado");
      return () => nudo.delete();
    });
  }
  await aplicarPasos(pasos);
}

export function recuperacionSesion(pj) {
  const { voluntad, cienciaGastada } = pj.system;
  if (voluntad.valor == null || voluntad.max == null) return null;
  const reservados = cienciaGastada.filter(gasto => gasto.recupera === "inicioSesion");
  if (!reservados.length) return null;
  const cantidad = reservados.reduce((total, gasto) => total + gasto.cantidad, 0);
  const nuevoValor = Math.max(voluntad.valor, Math.min(voluntad.max, voluntad.valor + cantidad));
  return {
    cantidad: nuevoValor - voluntad.valor,
    cambio: {
      "system.voluntad.valor": nuevoValor,
      "system.cienciaGastada": cienciaGastada.filter(gasto => gasto.recupera !== "inicioSesion"),
    },
  };
}

export async function iniciarSesion(crisalida, sesionAnterior, recuperar = []) {
  if (!game.user.isGM) throw error("SoloDJ");
  if (crisalida.system.sesionActual !== sesionAnterior) throw error("DatosCambiaron");
  const miembros = await miembrosDe(crisalida);
  const pasos = [];
  for (const pj of miembros) {
    for (const virtud of pj.items.filter(item => item.type === "virtud" && item.system.usadaSesion)) {
      pasos.push(cambiar(virtud, "system.usadaSesion", true, false));
    }
    if (recuperar.includes(pj.uuid)) {
      pasos.push(async () => {
        const recuperacion = recuperacionSesion(pj);
        if (!recuperacion) throw error("DatosCambiaron");
        const anterior = pj.system.voluntad.valor;
        const { cienciaGastada: gastos, trastornos } = pj.system.toObject();
        const valorNuevo = recuperacion.cambio["system.voluntad.valor"];
        const gastosNuevos = recuperacion.cambio["system.cienciaGastada"];
        const coincide = () => {
          const actual = pj.system.toObject();
          return actual.voluntad.valor === valorNuevo && actual.cienciaGastada.length === gastosNuevos.length
            && actual.cienciaGastada.every((gasto, indice) => foundry.utils.objectsEqual(gasto, gastosNuevos[indice]));
        };
        await pj.update(recuperacion.cambio);
        if (!coincide()) throw error("DatosCambiaron");
        return async () => {
          if (!coincide()) throw error("DatosCambiaron");
          await pj.update({ "system.voluntad.valor": anterior, "system.cienciaGastada": gastos });
          // Restaurar la Voluntad puede activar D7 al cruzar cero durante la reversión.
          if (cruzaCero(valorNuevo, anterior)) await pj.update({ "system.trastornos": trastornos });
        };
      });
    }
  }
  pasos.push(cambiar(crisalida, "system.sesionActual", sesionAnterior, sesionAnterior + 1));
  await aplicarPasos(pasos);
}
