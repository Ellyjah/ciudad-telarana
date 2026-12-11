/**
 * Ciudad Telaraña: tirada de acción desde la hoja (CT-31). Diálogo (DialogV2), dados de Foundry y mensaje de chat.
 * La regla la aplica dice.resolver; aquí solo se recogen las opciones y se tiran los Roll que la alimentan.
 * El mensaje lleva el desglose (CT-32): dados, dado objetivo, explosiones, crítico y pifia. Apostar Voluntad (CT-33, p. 83)
 * da ventaja y descuenta solo su coste (1, o 3 con crítico o pifia).
 */
import { HABILIDADES } from "../data/claves.mjs";
import { dadoObjetivo, resolver } from "../rules/dice.mjs";

const APUESTA = { fuente: "apuestaVoluntad", tipo: "ventaja" }; // la añade dice.resolver; aquí solo para el dado objetivo
import { comparacionAccion, condicionesAccion, desgloseAccion, puntuacionAccion } from "./opciones.mjs";
import { botonesMensaje, trasTiradaAtencion } from "./impacto.mjs";

const { DialogV2 } = foundry.applications.api;
const RUTA = "systems/ciudad-telarana/templates/tiradas";

function datosDelActor(actor, habilidad) {
  const system = actor.system;
  const datos = system.habilidades[habilidad];
  const virtudItem = actor.items.find((i) => i.type === "virtud" && !i.system.negativa);
  return {
    datos,
    virtud: virtudItem ? { clave: virtudItem.system.clave, habilidadElegida: virtudItem.system.habilidadElegida } : null,
    trastornos: actor.items.filter((i) => i.type === "virtud" && i.system.negativa && !i.system.usadaSesion)
  };
}

/** Lee el formulario del diálogo y lo convierte en las opciones de la tirada. */
function leerFormulario(form, actor, habilidad, fijado = {}) {
  const f = new foundry.applications.ux.FormDataExtended(form).object;
  const { datos, virtud } = datosDelActor(actor, habilidad);
  const atributo = f.atributo;
  const dificultad = f.dificultad === "libre" ? f.dificultadLibre : Number(f.dificultad);
  const opciones = {
    habilidad, atributo, especialidad: f.especialidad ?? "noHaceFalta",
    puntuacion: puntuacionAccion({ atributo: actor.system.atributos[atributo].valor, nivel: datos.nivel, especialidad: f.especialidad }),
    dificultad: Number.isInteger(dificultad) ? dificultad : null,
    comparacion: comparacionAccion(f.contra),
    trastornoId: f.trastorno || null,
    atencion: fijado.atencion ?? null, paciente: fijado.paciente?.uuid ?? null,
    apuesta: !!f.apuesta && actor.system.voluntad.valor != null,
    condiciones: [...condicionesAccion({
      habilidad, virtud, criterioDJ: f.criterioDJ || null, accionEquipo: !!f.accionEquipo, trastorno: !!f.trastorno, ciencia: f.ciencia || null
    }), ...(fijado.condiciones ?? [])], // CT-52: apoyo, entorpecimiento y Ventajista
    conflicto: fijado.conflicto ?? null
  };
  opciones.objetivo = dadoObjetivo(opciones.apuesta ? [...opciones.condiciones, APUESTA] : opciones.condiciones);
  return opciones;
}

/** Abre el diálogo de la tirada de una habilidad del PJ. Devuelve el mensaje creado o null si se cancela. */
export async function dialogoAccion(actor, habilidad, fijado = {}) {
  const CT = CONFIG.CT;
  const { datos, virtud, trastornos } = datosDelActor(actor, habilidad);
  const contexto = {
    habilidad: CT.habilidades[habilidad].etiqueta,
    atributos: Object.entries(CT.atributos).map(([clave, a]) => ({ clave, etiqueta: a.etiqueta, valor: actor.system.atributos[clave].valor, elegido: clave === datos.atributo })),
    conEspecialidades: HABILIDADES[habilidad].especialidades,
    especialidades: datos.especialidades.map((e) => ({ valor: e, etiqueta: habilidad === "cienciaTorcida" ? CT.poderes[e]?.etiqueta ?? e : e })),
    dificultades: CT.tablas.dificultad.filas,
    virtuoso: virtud?.clave === "virtuoso" && virtud.habilidadElegida === habilidad,
    trastornos: trastornos.map((t) => ({ id: t.id, nombre: t.name })),
    voluntad: actor.system.voluntad.valor,
    dificultadFijada: fijado.dificultad ?? null, contraDefensa: fijado.contra === "defensa",
    condicionesFijas: (fijado.condiciones ?? []).map((c) => `${game.i18n.localize(`CT.Tirada.Fuente.${c.fuente}`)}: ${game.i18n.localize(`CT.Tirada.Tipo.${c.tipo}`)}`),
    notaAtencion: fijado.atencion ? game.i18n.format(`CT.Atencion.${fijado.atencion}.Dialogo`, { nombre: fijado.paciente.name }) : null
  };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/dialogo-accion.hbs`, contexto);

  const actualizarPrevia = (form) => {
    const o = leerFormulario(form, actor, habilidad, fijado);
    form.querySelector("[data-previa-puntuacion]").textContent = o.puntuacion ?? "—";
    form.querySelector("[data-previa-objetivo]").textContent = game.i18n.localize(`CT.Tirada.Objetivo.${o.objetivo}`);
    form.querySelector("[name=dificultadLibre]").closest("label").hidden = form.elements.dificultad.value !== "libre";
  };

  const opciones = await DialogV2.prompt({
    window: { title: game.i18n.format("CT.Tirada.Titulo", { habilidad: game.i18n.localize(contexto.habilidad) }), icon: "fa-solid fa-dice-d10" },
    classes: ["ct", "ct-dialogo-tirada"],
    position: { width: 440 },
    content,
    ok: { label: "CT.Tirada.Tirar", icon: "fa-solid fa-dice-d10", callback: (event, button) => leerFormulario(button.form, actor, habilidad, fijado) },
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      form.addEventListener("change", () => actualizarPrevia(form));
      actualizarPrevia(form);
    },
    rejectClose: false
  });
  if (!opciones) return null;
  if (opciones.puntuacion == null) return ui.notifications.warn("CT.Tirada.SinAtributo", { localize: true }), null;
  if (opciones.dificultad == null) return ui.notifications.warn("CT.Tirada.SinDificultad", { localize: true }), null;
  return tirarAccion(actor, opciones);
}

/** Tirada de una habilidad de la ficha de un PNJ (CT-41): puntuación final de la ficha, sin atributo ni apuesta. */
export async function dialogoAccionPnj(actor, indice, fijado = {}) {
  const CT = CONFIG.CT;
  const fila = actor.system.habilidades[indice];
  if (!fila) return null;
  const etiqueta = fila.clave ? game.i18n.localize(CT.habilidades[fila.clave].etiqueta) : fila.nombre || "—";
  const leer = (form) => {
    const f = new foundry.applications.ux.FormDataExtended(form).object;
    const dificultad = f.dificultad === "libre" ? f.dificultadLibre : Number(f.dificultad);
    const condiciones = [...condicionesAccion({ habilidad: fila.clave, criterioDJ: f.criterioDJ || null, accionEquipo: !!f.accionEquipo, ciencia: f.ciencia || null }), ...(fijado.condiciones ?? [])];
    return {
      habilidad: fila.clave, etiqueta, atributo: null, especialidad: "noHaceFalta", puntuacion: fila.puntuacion,
      dificultad: Number.isInteger(dificultad) ? dificultad : null, comparacion: comparacionAccion(f.contra),
      condiciones, objetivo: dadoObjetivo(condiciones), conflicto: fijado.conflicto ?? null
    };
  };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/dialogo-accion.hbs`, {
    pnj: true, dificultades: CT.tablas.dificultad.filas,
    dificultadFijada: fijado.dificultad ?? null, contraDefensa: fijado.contra === "defensa",
    condicionesFijas: (fijado.condiciones ?? []).map((c) => `${game.i18n.localize(`CT.Tirada.Fuente.${c.fuente}`)}: ${game.i18n.localize(`CT.Tirada.Tipo.${c.tipo}`)}`)
  });
  const opciones = await DialogV2.prompt({
    window: { title: game.i18n.format("CT.Tirada.Titulo", { habilidad: etiqueta }), icon: "fa-solid fa-dice-d10" },
    classes: ["ct", "ct-dialogo-tirada"],
    position: { width: 440 },
    content,
    ok: { label: "CT.Tirada.Tirar", icon: "fa-solid fa-dice-d10", callback: (event, button) => leer(button.form) },
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      const previa = () => {
        const o = leer(form);
        form.querySelector("[data-previa-puntuacion]").textContent = o.puntuacion;
        form.querySelector("[data-previa-objetivo]").textContent = game.i18n.localize(`CT.Tirada.Objetivo.${o.objetivo}`);
        form.querySelector("[name=dificultadLibre]").closest("label").hidden = form.elements.dificultad.value !== "libre";
      };
      form.addEventListener("change", previa);
      previa();
    },
    rejectClose: false
  });
  if (!opciones) return null;
  if (opciones.dificultad == null) return ui.notifications.warn("CT.Tirada.SinDificultad", { localize: true }), null;
  return tirarAccion(actor, opciones);
}

/** Un Roll de 3d10 por lanzamiento hasta que el dado objetivo no sea 10 (p. 82). Devuelve los Roll y un rng con sus valores. */
export async function lanzar3d10(objetivo) {
  const { indices } = CONFIG.CT.tiradas.dadoObjetivo;
  const caras = CONFIG.CT.tiradas.accion.caras;
  const rolls = [];
  const valores = [];
  for (;;) {
    const roll = await new Roll("3d10").evaluate();
    const dados = roll.dice[0].results.map((r) => r.result);
    rolls.push(roll);
    valores.push(...dados);
    if ([...dados].sort((a, b) => a - b)[indices[objetivo]] !== caras) break;
  }
  let i = 0;
  return { rolls, rng: () => valores[i++] };
}

/**
 * Tira con dados de Foundry (un Roll de 3d10 por lanzamiento, con las explosiones) y resuelve con dice.resolver.
 * Los Roll van en el mensaje: se ven en 3D, respetan el modo de tirada y quedan en el registro.
 */
export async function tirarAccion(actor, opciones) {
  const { rolls, rng } = await lanzar3d10(opciones.objetivo);
  const resultado = resolver({
    puntuacion: opciones.puntuacion, dificultad: opciones.dificultad, comparacion: opciones.comparacion, condiciones: opciones.condiciones,
    apuesta: !!opciones.apuesta
  }, rng);

  if (opciones.trastornoId) await actor.items.get(opciones.trastornoId)?.update({ "system.usadaSesion": true }); // D7: 1 vez por sesión
  let apuesta = null;
  if (resultado.apuesta) { // p. 83: se pierde de inmediato; si cruza 0, PjData._preUpdate aplica D7
    const antes = actor.system.voluntad.valor;
    apuesta = { coste: resultado.costeApuesta, antes, despues: antes - resultado.costeApuesta };
    await actor.update({ "system.voluntad.valor": apuesta.despues });
  }

  const CT = CONFIG.CT;
  const contexto = {
    habilidad: opciones.habilidad, atributo: opciones.atributo,
    especialidad: ["noHaceFalta", "faltaAtributo", "faltaCero"].includes(opciones.especialidad) ? null : opciones.especialidad,
    sinEspecialidad: ["faltaAtributo", "faltaCero"].includes(opciones.especialidad) ? opciones.especialidad : null,
    atencion: opciones.atencion ?? null, paciente: opciones.paciente ?? null,
    conflicto: opciones.conflicto ?? null
  };
  const desglose = desgloseAccion(resultado);
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/mensaje-accion.hbs`, {
    habilidad: opciones.etiqueta ?? CT.habilidades[opciones.habilidad].etiqueta, atributo: opciones.atributo ? CT.atributos[opciones.atributo].etiqueta : null,
    resultado, contexto, apuesta,
    notaAtencion: opciones.atencion ? game.i18n.format(`CT.Atencion.${opciones.atencion}.Mensaje`, { nombre: fromUuidSync(opciones.paciente)?.name }) : null,
    especialidad: contexto.especialidad && opciones.habilidad === "cienciaTorcida" ? CT.poderes[contexto.especialidad]?.etiqueta : contexto.especialidad,
    veredicto: resultado.pifia ? "pifia" : resultado.critico ? "critico" : resultado.exito ? "exito" : "fallo",
    desglose,
    suma: game.i18n.format("CT.Tirada.Suma", { dados: desglose.suma, puntuacion: resultado.puntuacion, total: resultado.total }),
    margen: resultado.margen > 0 ? `+${resultado.margen}` : resultado.margen
  });
  const datos = {
    speaker: ChatMessage.getSpeaker({ actor }), content, rolls, sound: CONFIG.sounds.dice,
    flags: { "ciudad-telarana": { tirada: { tipo: "accion", actorUuid: actor.uuid, resultado, contexto, apuesta } } }
  };
  ChatMessage.applyRollMode(datos, game.settings.get("core", "rollMode"));
  const mensaje = await ChatMessage.create(datos);
  if (mensaje) trasTiradaAtencion(mensaje);
  return mensaje;
}

/** Gancho de los mensajes de tirada (CT-32): despliega o pliega el desglose. */
export function alPintarMensaje(message, html) {
  if (!message.flags["ciudad-telarana"]?.tirada) return;
  botonesMensaje(message, html); // CT-34: «Tirar impacto» y «Aplicar daño»
  html.querySelector(".ct-desglose-alternar")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.currentTarget.closest(".ct-mensaje-tirada").classList.toggle("ct-desglose-abierto");
  });
}
