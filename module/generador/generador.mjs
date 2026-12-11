/**
 * Ciudad Telaraña: generador de personajes (CT-24, CONTRATOS 7.1, D22).
 * Ventana de pasos (pp. 66-73). Valida con generador/datos.mjs (personaje.mjs) y crea el PJ con Vida y Voluntad al máximo.
 * Los jugadores autorizados (CT-25) envían los datos por socket (acceso.mjs) y crearPj se ejecuta en el cliente de la DJ.
 */
import { ATRIBUTOS, HABILIDADES, PODERES, VIRTUDES } from "../data/claves.mjs";
import { PASOS, datosIniciales, sistemaDesdeDatos, textoAHtml, validar } from "./datos.mjs";
import { solicitarCreacion } from "./acceso.mjs";
import { sincronizarPropiedad } from "../crisalida/gestion.mjs";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const ajuste = (clave) => game.settings.get("ciudad-telarana", clave);

/** Lo que la validación necesita saber del mundo: ajustes y, si hay Crisálida, sus virtudes ocupadas y su Reflejo. */
export async function contextoValidacion(crisalidaUuid) {
  const contexto = {
    ajustes: { especialidadesCienciaTorcida: ajuste("especialidadesCienciaTorcida"), maximoHabilidad: ajuste("maximoHabilidad") },
    virtudesOcupadas: [], necesitaReflejo: false, crisalida: null
  };
  const crisalida = crisalidaUuid ? await fromUuid(crisalidaUuid) : null;
  if (crisalida?.type !== "crisalida") return contexto;
  contexto.crisalida = crisalida;
  for (const uuid of crisalida.system.miembros) {
    const miembro = await fromUuid(uuid);
    for (const v of miembro?.items ?? []) if (v.type === "virtud" && !v.system.negativa && v.system.clave) contexto.virtudesOcupadas.push(v.system.clave);
  }
  contexto.necesitaReflejo = !crisalida.items.some((i) => i.type === "nudo" && i.system.tipo === "reflejo");
  return contexto;
}

/**
 * Crea el PJ en el cliente que llama (la DJ). Vuelve a validar: no confía en lo que validó la ventana.
 * @param {object} datos           los del generador (datos.mjs)
 * @param {object} [opciones]
 * @param {string} [opciones.propietario]  id del usuario que recibe el nivel OWNER (CT-25)
 */
export async function crearPj(datos, { propietario = null } = {}) {
  const contexto = await contextoValidacion(datos.crisalida);
  const { ok, errores } = validar(datos, contexto);
  if (!ok) return { ok: false, errores };

  const virtud = {
    type: "virtud", name: game.i18n.localize(CONFIG.CT.virtudes[datos.virtud].etiqueta),
    system: { clave: datos.virtud, habilidadElegida: datos.virtud === "virtuoso" ? datos.habilidadElegida : null }
  };
  const ownership = propietario ? { [propietario]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } : {};
  const actor = await Actor.create({ name: datos.nombre.trim(), type: "pj", system: sistemaDesdeDatos(datos), items: [virtud], ownership });
  // Vida y Voluntad al máximo: los máximos ya tienen en cuenta la virtud (Vital, Voluntarioso).
  await actor.update({ "system.vida.valor": actor.system.vida.max, "system.voluntad.valor": actor.system.voluntad.max });

  const crisalida = contexto.crisalida;
  if (crisalida) {
    await sincronizarPropiedad(crisalida, [...crisalida.system.miembros, actor.uuid]); // CT-43: miembros y propiedad (CONTRATOS 4.3)
    const nudo = (n, tipo) => ({
      type: "nudo", name: n.nombre.trim(),
      system: { tipo, estado: "abierto", creadoPor: actor.uuid, ubicacion: n.ubicacion.trim(), descripcion: textoAHtml(n.descripcion) }
    });
    const nudos = datos.nudos.map((n) => nudo(n, "personal"));
    if (contexto.necesitaReflejo) nudos.push(nudo(datos.reflejo, "reflejo"));
    await crisalida.createEmbeddedDocuments("Item", nudos);
  }
  return { ok: true, actor };
}

const traducir = ({ clave, datos }) => game.i18n.format(clave, Object.fromEntries(
  Object.entries(datos).map(([k, v]) => [k, typeof v === "string" ? game.i18n.localize(v) : v])));

export class GeneradorPj extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "ct-generador",
    tag: "form",
    classes: ["ct", "ct-generador"],
    window: { title: "CT.Generador.Titulo", icon: "fa-solid fa-user-plus", resizable: true },
    position: { width: 640, height: 720 },
    form: { handler: GeneradorPj.#alCambiar, submitOnChange: true, closeOnSubmit: false },
    actions: { irPaso: GeneradorPj.#irPaso, anterior: GeneradorPj.#anterior, siguiente: GeneradorPj.#siguiente, crear: GeneradorPj.#crear }
  };

  static PARTS = { generador: { template: "systems/ciudad-telarana/templates/generador/generador.hbs", scrollable: [".ct-generador-cuerpo"] } };

  #datos = datosIniciales();
  #paso = 0;
  #creando = false;

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const datos = this.#datos;
    const contexto = await contextoValidacion(datos.crisalida);
    const r = validar(datos, contexto);
    const paso = PASOS[this.#paso];
    const CT = CONFIG.CT;
    const filasReparto = CT.tablas.reparto.filas;
    const versatil = datos.virtud === "versatil";
    const esperadoDe = (f, i) => versatil && CT.personaje.versatil.pasos.includes(i + 1) ? CT.personaje.versatil.habilidadesPorPaso : f.cantidad;
    const usados = (nivel) => Object.values(datos.niveles).filter((n) => n === nivel).length;
    /** CT-60: cada habilidad solo ofrece su nivel actual y los niveles con huecos libres (Ciencia Torcida, solo en sus pasos). */
    const opcionesNivel = (clave) => [0, ...filasReparto.filter((f, i) => f.nivel === datos.niveles[clave]
      || ((clave !== "cienciaTorcida" || CT.tablas.reparto.pasosCienciaTorcida.includes(i + 1)) && usados(f.nivel) < esperadoDe(f, i))).map((f) => f.nivel)].sort((a, b) => a - b);
    return Object.assign(context, {
      datos, paso, esDJ: game.user.isGM,
      sinDJ: !game.user.isGM && !game.users.activeGM,
      [`paso_${paso}`]: true,
      pasos: PASOS.map((p, i) => ({ id: p, indice: i, numero: i + 1, activo: i === this.#paso, conError: r.errores[p].length > 0 })),
      primero: this.#paso === 0, ultimo: this.#paso === PASOS.length - 1, ok: r.ok,
      errores: r.errores[paso].map(traducir), avisos: r.avisos[paso].map(traducir),
      // Todos los clientes reciben todos los actores: solo se ofrecen las Crisálidas que el usuario puede ver.
      crisalidas: game.actors.filter((a) => a.type === "crisalida" && a.testUserPermission(game.user, "OBSERVER")).map((a) => ({ uuid: a.uuid, nombre: a.name })),
      atributos: ATRIBUTOS.map((k) => ({ clave: k, etiqueta: CT.atributos[k].etiqueta, valor: datos.atributos[k] })),
      totalAtributos: ATRIBUTOS.reduce((s, k) => s + (datos.atributos[k] ?? 0), 0),
      puntosAtributos: CT.personaje.atributos.puntos,
      reparto: filasReparto.map((f, i) => ({ nivel: f.nivel, esperado: esperadoDe(f, i), actual: usados(f.nivel) })),
      habilidades: Object.keys(HABILIDADES).map((k) => ({ clave: k, etiqueta: CT.habilidades[k].etiqueta, nivel: datos.niveles[k], ciencia: k === "cienciaTorcida", opciones: opcionesNivel(k) })),
      especialidades: Object.keys(HABILIDADES).filter((k) => HABILIDADES[k].especialidades && datos.niveles[k] > 0).map((k) => ({
        clave: k, etiqueta: CT.habilidades[k].etiqueta, nivel: datos.niveles[k],
        permitidas: r.derivados.especialidadesPermitidas[k],
        texto: datos.especialidades[k].join(", "),
        poderes: k === "cienciaTorcida" ? PODERES.map((p) => ({ clave: p, etiqueta: CT.poderes[p].etiqueta, marcado: datos.especialidades[k].includes(p) })) : null
      })),
      virtudes: VIRTUDES.map((v) => ({ clave: v, etiqueta: CT.virtudes[v].etiqueta, ocupada: contexto.virtudesOcupadas.includes(v) })),
      habilidadesVirtuoso: Object.keys(HABILIDADES).map((k) => ({ clave: k, etiqueta: CT.habilidades[k].etiqueta })),
      nudos: datos.nudos.map((n, i) => ({ ...n, indice: i, numero: i + 1 })),
      hayCrisalida: !!contexto.crisalida, necesitaReflejo: contexto.necesitaReflejo,
      resumen: {
        vida: r.derivados.vida.max, voluntad: r.derivados.voluntad.max,
        defensaFisica: r.derivados.defensaFisica, defensaMental: r.derivados.defensaMental, iniciativa: r.derivados.iniciativa
      }
    });
  }

  /** Cada cambio del paso visible se guarda en los datos del generador y se vuelve a validar. */
  static async #alCambiar(event, form, formData) {
    const d = foundry.utils.expandObject(formData.object);
    const datos = this.#datos;
    for (const k of ["nombre", "concepto", "ocupacion", "descripcion", "equipoPersonal", "equipacion"]) if (k in d) datos[k] = d[k] ?? "";
    if ("crisalida" in d) datos.crisalida = d.crisalida || null;
    for (const [k, v] of Object.entries(d.atributos ?? {})) datos.atributos[k] = Number.isInteger(v) ? v : null;
    for (const [k, v] of Object.entries(d.niveles ?? {})) datos.niveles[k] = Number(v) || 0;
    for (const [k, v] of Object.entries(d.especialidades ?? {})) {
      datos.especialidades[k] = typeof v === "string"
        ? [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))]
        : PODERES.filter((p) => v[p]);
    }
    if ("virtud" in d) datos.virtud = d.virtud || null;
    if ("habilidadElegida" in d) datos.habilidadElegida = d.habilidadElegida || null;
    for (const [i, n] of Object.entries(d.nudos ?? {})) Object.assign(datos.nudos[i], n);
    if (d.reflejo) Object.assign(datos.reflejo, d.reflejo);
    return this.render();
  }

  static #irPaso(event, target) { this.#paso = Number(target.dataset.paso); return this.render(); }
  static #anterior() { this.#paso = Math.max(0, this.#paso - 1); return this.render(); }
  static #siguiente() { this.#paso = Math.min(PASOS.length - 1, this.#paso + 1); return this.render(); }

  static async #crear() {
    if (this.#creando) return;
    this.#creando = true;
    try {
      // La DJ crea en su cliente; un jugador lo pide por socket a la DJ activa, que vuelve a comprobarlo todo.
      const resultado = game.user.isGM ? await crearPj(this.#datos) : await solicitarCreacion(this.#datos);
      if (!resultado.ok) {
        if (resultado.motivo === "CT.Generador.SinDJ") this.render();
        return ui.notifications.error(resultado.motivo ?? "CT.Generador.Error.Incompleto", { localize: true });
      }
      const actor = resultado.actor ?? await fromUuid(resultado.actorUuid);
      ui.notifications.info(game.i18n.format("CT.Generador.Creado", { nombre: actor?.name ?? this.#datos.nombre }));
      await this.close();
      actor?.sheet.render(true);
    } finally {
      this.#creando = false;
    }
  }
}
