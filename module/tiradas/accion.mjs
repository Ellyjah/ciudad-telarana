/**
 * Ciudad Telaraña: tirada de acción desde la hoja (CT-31). Diálogo (DialogV2), dados de Foundry y mensaje de chat.
 * La regla la aplica dice.resolver; aquí solo se recogen las opciones y se tiran los Roll que la alimentan.
 * El mensaje lleva el desglose (CT-32): dados, dado objetivo, explosiones, crítico y pifia. Apostar Voluntad (CT-33, p. 83)
 * da ventaja y descuenta solo su coste (1, o 3 con crítico o pifia).
 */
import { HABILIDADES } from "../data/claves.mjs";
import { EFECTOS_PODERES } from "../data/efectos-poderes.mjs";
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

/**
 * Efectos de un poder para su ventana propia (p. 113): el efecto se elige antes de tirar y fija la dificultad.
 * Contra la Defensa mental o el Horror de un blanco, se toma del token marcado como objetivo; si no hay, se escribe.
 */
function opcionesEfecto(poder, objetivo) {
  const CT = CONFIG.CT;
  const defensa = objetivo?.system.defensaMental ?? null;
  const horror = objetivo?.system.horror?.valor ?? null;
  const opciones = [];
  CT.poderes[poder].efectos.forEach((efecto, n) => {
    const nombre = EFECTOS_PODERES[poder]?.[n]?.nombre ?? `${game.i18n.localize(CT.poderes[poder].etiqueta)} ${n + 1}`;
    const { tipo, valor, valorAjeno } = efecto.dificultad;
    const anadir = (clave, etiqueta, dificultad, contra, texto) => opciones.push({ valor: clave, dificultad, contra, gasto: efecto.gasto,
      etiqueta: game.i18n.format("CT.Ciencia.OpcionEfecto", { nombre: etiqueta, gasto: efecto.gasto, dificultad: texto ?? dificultad ?? "—" }) });
    const tipoTexto = (d) => `${game.i18n.localize(`CT.HojaItem.Dificultad.${tipo}`)}${d == null ? "" : ` (${d})`}`;
    if (tipo === "numero") {
      anadir(`${n}`, nombre, valor, "dificultad");
      if (valorAjeno != null) anadir(`${n}:ajeno`, `${nombre} (${game.i18n.localize("CT.Ciencia.ReflejoAjeno")})`, valorAjeno, "dificultad");
    } else if (tipo === "defensaMental") anadir(`${n}`, nombre, defensa, "defensa", tipoTexto(defensa));
    else if (tipo === "horror") anadir(`${n}`, nombre, horror, "dificultad", tipoTexto(horror));
    else if (tipo === "mayorDefensaHorror") {
      const mayor = [defensa, horror].filter((v) => v != null).reduce((a, b) => Math.max(a, b), -Infinity);
      const d = Number.isFinite(mayor) ? mayor : null;
      anadir(`${n}`, nombre, d, "defensa", tipoTexto(d));
    } else anadir(`${n}`, nombre, null, "dificultad", tipoTexto(null));
  });
  opciones.push({ valor: "libre", dificultad: null, contra: "dificultad", gasto: null, etiqueta: game.i18n.localize("CT.Ciencia.EfectoPropio") });
  return opciones;
}

/** Lee el formulario del diálogo y lo convierte en las opciones de la tirada. */
function leerFormulario(form, actor, habilidad, fijado = {}) {
  const f = new foundry.applications.ux.FormDataExtended(form).object;
  const { datos, virtud } = datosDelActor(actor, habilidad);
  const atributo = f.atributo;
  const poder = fijado.poder ?? null; // ventana propia de un poder: el poder es la especialidad y el efecto fija la dificultad
  const especialidad = poder ?? f.especialidad ?? "noHaceFalta";
  const dificultad = poder || f.dificultad === "libre" ? f.dificultadLibre : Number(f.dificultad);
  const opciones = {
    habilidad, atributo, especialidad, efecto: poder ? f.efecto ?? null : null,
    puntuacion: puntuacionAccion({ atributo: actor.system.atributos[atributo].valor, nivel: datos.nivel, especialidad }),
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
  const poder = fijado.poder ?? null;
  const objetivo = poder ? game.user.targets.first()?.actor ?? null : null;
  const contexto = {
    habilidad: CT.habilidades[habilidad].etiqueta,
    efectosPoder: poder ? opcionesEfecto(poder, objetivo) : null,
    notaObjetivo: poder ? (objetivo ? game.i18n.format("CT.Ciencia.Objetivo", { nombre: objetivo.name }) : game.i18n.localize("CT.Ciencia.SinObjetivo")) : null,
    atributos: Object.entries(CT.atributos).map(([clave, a]) => ({ clave, etiqueta: a.etiqueta, valor: actor.system.atributos[clave].valor, elegido: clave === HABILIDADES[habilidad].atributo })), // el habitual; otro solo para esta tirada (p. 69)
    conEspecialidades: !poder && HABILIDADES[habilidad].especialidades,
    // Fuera de un conflicto, los poderes se usan desde su ventana propia; aquí, Ciencia Torcida para otros usos.
    // En un conflicto la acción se registra desde esta ventana, así que siguen ofreciéndose.
    especialidades: datos.especialidades.filter((e) => fijado.conflicto || !CT.poderes[e])
      .map((e) => ({ valor: e, etiqueta: CT.poderes[e]?.etiqueta ?? e })),
    dificultades: CT.tablas.dificultad.filas,
    virtuoso: virtud?.clave === "virtuoso" && virtud.habilidadElegida === habilidad,
    trastornos: trastornos.map((t) => ({ id: t.id, nombre: t.name })),
    voluntad: actor.system.voluntad.valor,
    dificultadFijada: fijado.dificultad ?? null, contraDefensa: fijado.contra === "defensa",
    condicionesFijas: (fijado.condiciones ?? []).map((c) => `${game.i18n.localize(`CT.Tirada.Fuente.${c.fuente.split(":")[0]}`)}: ${game.i18n.localize(`CT.Tirada.Tipo.${c.tipo}`)}`),
    notaAtencion: fijado.atencion ? game.i18n.format(`CT.Atencion.${fijado.atencion}.Dialogo`, { nombre: fijado.paciente.name }) : null
  };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/dialogo-accion.hbs`, contexto);

  const actualizarPrevia = (form) => {
    const o = leerFormulario(form, actor, habilidad, fijado);
    form.querySelector("[data-previa-puntuacion]").textContent = o.puntuacion ?? "—";
    form.querySelector("[data-previa-objetivo]").textContent = game.i18n.localize(`CT.Tirada.Objetivo.${o.objetivo}`);
    if (form.elements.dificultad) form.querySelector("[name=dificultadLibre]").closest("label").hidden = form.elements.dificultad.value !== "libre";
  };
  // Al elegir el efecto se rellenan la dificultad y contra qué se compara.
  const aplicarEfecto = (form) => {
    const efecto = contexto.efectosPoder.find((e) => e.valor === form.elements.efecto.value);
    form.elements.dificultadLibre.value = efecto?.dificultad ?? "";
    form.elements.contra.value = efecto?.contra ?? "dificultad";
  };
  const titulo = poder ? game.i18n.format("CT.Ciencia.Usar", { poder: game.i18n.localize(CT.poderes[poder].etiqueta) })
    : game.i18n.format("CT.Tirada.Titulo", { habilidad: game.i18n.localize(contexto.habilidad) });

  const opciones = await DialogV2.prompt({
    window: { title: titulo, icon: poder ? "fa-solid fa-atom" : "fa-solid fa-dice-d10" },
    classes: ["ct", "ct-dialogo-tirada"],
    position: { width: 440 },
    content,
    ok: { label: "CT.Tirada.Tirar", icon: "fa-solid fa-dice-d10", callback: (event, button) => leerFormulario(button.form, actor, habilidad, fijado) },
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form");
      if (poder) {
        form.elements.efecto.addEventListener("change", () => aplicarEfecto(form));
        aplicarEfecto(form);
      }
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
  // indice: posición de la habilidad, o id de una capacidad especial (D35), que tira con su valor.
  const capacidad = typeof indice === "string" ? actor.items.get(indice) : null;
  const fila = capacidad?.type === "capacidad"
    ? { clave: null, nombre: capacidad.name, puntuacion: capacidad.system.valor }
    : actor.system.habilidades[indice];
  if (!fila) return null;
  const etiqueta = fila.clave ? game.i18n.localize(CT.habilidades[fila.clave].etiqueta) : fila.nombre || "—";
  const leer = (form) => {
    const f = new foundry.applications.ux.FormDataExtended(form).object;
    const dificultad = f.dificultad === "libre" ? f.dificultadLibre : Number(f.dificultad);
    const condiciones = [...condicionesAccion({ habilidad: fila.clave, criterioDJ: f.criterioDJ || null, accionEquipo: !!f.accionEquipo, ciencia: f.ciencia || null }), ...(fijado.condiciones ?? [])];
    return {
      habilidad: fila.clave, etiqueta, atributo: null, especialidad: "noHaceFalta", puntuacion: fila.puntuacion,
      sinImpacto: capacidad?.type === "capacidad" && !capacidad.system.impacto,
      dificultad: Number.isInteger(dificultad) ? dificultad : null, comparacion: comparacionAccion(f.contra),
      condiciones, objetivo: dadoObjetivo(condiciones), conflicto: fijado.conflicto ?? null
    };
  };
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/dialogo-accion.hbs`, {
    pnj: true, dificultades: CT.tablas.dificultad.filas,
    dificultadFijada: fijado.dificultad ?? null, contraDefensa: fijado.contra === "defensa",
    condicionesFijas: (fijado.condiciones ?? []).map((c) => `${game.i18n.localize(`CT.Tirada.Fuente.${c.fuente.split(":")[0]}`)}: ${game.i18n.localize(`CT.Tirada.Tipo.${c.tipo}`)}`)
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
  // H01 (p. 113): un poder fallado cuesta 1 de Voluntad; con éxito, la DJ fija el gasto desde el mensaje. Se anota en cienciaGastada.
  const poder = opciones.habilidad === "cienciaTorcida" && CT.poderes[opciones.especialidad] ? opciones.especialidad : null;
  const ciencia = poder && !resultado.exito ? await gastarCiencia(actor, poder, 1) : null;
  const contexto = {
    habilidad: opciones.habilidad, atributo: opciones.atributo,
    especialidad: ["noHaceFalta", "faltaAtributo", "faltaCero"].includes(opciones.especialidad) ? null : opciones.especialidad,
    sinEspecialidad: ["faltaAtributo", "faltaCero"].includes(opciones.especialidad) ? opciones.especialidad : null,
    atencion: opciones.atencion ?? null, paciente: opciones.paciente ?? null,
    conflicto: opciones.conflicto ?? null,
    // Activar un poder no genera impacto (revisión de sus efectos, 2026-12-13); una capacidad, según su casilla.
    sinImpacto: !!poder || !!opciones.sinImpacto
  };
  const desglose = desgloseAccion(resultado);
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/mensaje-accion.hbs`, {
    habilidad: opciones.etiqueta ?? CT.habilidades[opciones.habilidad].etiqueta, atributo: opciones.atributo ? CT.atributos[opciones.atributo].etiqueta : null,
    resultado, contexto, apuesta, ciencia, cienciaPendiente: poder && resultado.exito,
    efectoPoder: poder && opciones.efecto ? nombreEfecto(poder, opciones.efecto) : null,
    notaAtencion: opciones.atencion ? game.i18n.format(`CT.Atencion.${opciones.atencion}.Mensaje`, { nombre: fromUuidSync(opciones.paciente)?.name }) : null,
    especialidad: contexto.especialidad && opciones.habilidad === "cienciaTorcida" ? game.i18n.localize(CT.poderes[contexto.especialidad]?.etiqueta ?? contexto.especialidad) : contexto.especialidad,
    veredicto: resultado.pifia ? "pifia" : resultado.critico ? "critico" : resultado.exito ? "exito" : "fallo",
    desglose,
    suma: game.i18n.format("CT.Tirada.Suma", { dados: desglose.suma, puntuacion: resultado.puntuacion, total: resultado.total }),
    margen: resultado.margen > 0 ? `+${resultado.margen}` : resultado.margen
  });
  const datos = {
    speaker: ChatMessage.getSpeaker({ actor }), content, rolls, sound: CONFIG.sounds.dice,
    flags: { "ciudad-telarana": { tirada: { tipo: "accion", actorUuid: actor.uuid, resultado, contexto, apuesta, poder, ciencia, efecto: opciones.efecto ?? null } } }
  };
  ChatMessage.applyRollMode(datos, game.settings.get("core", "rollMode"));
  const mensaje = await ChatMessage.create(datos);
  if (mensaje) trasTiradaAtencion(mensaje);
  return mensaje;
}

/** Nombre del efecto elegido en la ventana de un poder («2», «2:ajeno» o «libre»). */
function nombreEfecto(poder, efecto) {
  if (efecto === "libre") return game.i18n.localize("CT.Ciencia.EfectoPropioCorto");
  const [n, ajeno] = efecto.split(":");
  const nombre = EFECTOS_PODERES[poder]?.[Number(n)]?.nombre ?? efecto;
  return ajeno ? `${nombre} (${game.i18n.localize("CT.Ciencia.ReflejoAjeno")})` : nombre;
}

/** H01: descuenta Voluntad por un poder de Ciencia Torcida y la anota para recuperarla según el poder (CONTRATOS 9.5). */
export async function gastarCiencia(actor, poder, cantidad, recupera = CONFIG.CT.poderes[poder]?.recupera) {
  const antes = actor.system.voluntad.valor;
  if (antes == null) return null;
  const modo = typeof recupera === "string" ? recupera : Object.values(recupera ?? {})[0] ?? "inicioSesion";
  await actor.update({ "system.voluntad.valor": antes - cantidad, "system.cienciaGastada": [...actor.system.toObject().cienciaGastada, { poder, cantidad, recupera: modo, nota: "" }] });
  return { cantidad, antes, despues: antes - cantidad, recupera: modo };
}

/** H01: con éxito, la DJ elige el efecto (o un gasto libre) y su recuperación; se descuenta una sola vez. */
export async function dialogoGastoCiencia(mensaje) {
  const t = mensaje.flags["ciudad-telarana"]?.tirada;
  if (!game.user.isGM || !t?.poder || t.ciencia || !t.resultado.exito) return null;
  const actor = await fromUuid(t.actorUuid).catch(() => null);
  if (!actor) return null;
  const CT = CONFIG.CT;
  const p = CT.poderes[t.poder];
  const recuperaciones = typeof p.recupera === "string" ? [p.recupera] : Object.values(p.recupera);
  const elegido = t.efecto && t.efecto !== "libre" ? Number(t.efecto.split(":")[0]) : null;
  const content = await foundry.applications.handlebars.renderTemplate(`${RUTA}/dialogo-ciencia.hbs`, {
    efectos: p.efectos.map((e, n) => ({ n, gasto: e.gasto, dificultad: e.dificultad.tipo === "numero" ? e.dificultad.valor : "—",
      nombre: EFECTOS_PODERES[t.poder]?.[n]?.nombre ?? `${n + 1}`, elegido: n === elegido })),
    libreElegido: t.efecto === "libre",
    gastoInicial: elegido != null ? p.efectos[elegido]?.gasto ?? 1 : 1,
    recuperaciones: recuperaciones.map((r) => ({ clave: r, etiqueta: `CT.HojaItem.Recuperacion.${r}` }))
  });
  const datos = await DialogV2.prompt({
    window: { title: "CT.Ciencia.Titulo", icon: "fa-solid fa-atom" }, classes: ["ct", "ct-dialogo-tirada"], position: { width: 420 }, content,
    ok: { label: "CT.Ciencia.Gastar", callback: (e, b) => new foundry.applications.ux.FormDataExtended(b.form).object }, rejectClose: false
  });
  if (!datos) return null;
  const cantidad = datos.efecto === "libre" ? Number(datos.libre) : p.efectos[Number(datos.efecto)]?.gasto;
  if (!Number.isSafeInteger(cantidad) || cantidad < 0) return ui.notifications.warn("CT.Ciencia.Error", { localize: true }), null;
  const actual = game.messages.get(mensaje.id)?.flags["ciudad-telarana"]?.tirada;
  if (actual?.ciencia) return null; // ya se gastó
  await mensaje.update({ "flags.ciudad-telarana.tirada.ciencia": { cantidad } });
  const ciencia = await gastarCiencia(actor, t.poder, cantidad, datos.recupera);
  const texto = game.i18n.format("CT.Ciencia.Mensaje", { nombre: actor.name, cantidad, poder: game.i18n.localize(p.etiqueta), antes: ciencia?.antes ?? "—", despues: ciencia?.despues ?? "—" });
  return ChatMessage.create({ speaker: mensaje.speaker, whisper: mensaje.whisper, blind: mensaje.blind, content: `<div class="ct ct-mensaje-tirada"><p class="ct-mensaje-nota"><i class="fa-solid fa-atom"></i> ${texto}</p></div>` });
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
