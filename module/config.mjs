/**
 * Ciudad Telaraña. Configuración de reglas del manual preliminar.
 * Las páginas son las impresas y coinciden con la numeración del PDF.
 */
const dificultadNumerica = (valor, valorAjeno = null) => ({ tipo: "numero", valor, valorAjeno });
const dificultadVariable = tipo => ({ tipo, valor: null, valorAjeno: null });
const catalogo = (grupo, entradas) => Object.fromEntries(
  Object.entries(entradas).map(([clave, datos]) => [clave, { etiqueta: `CT.${grupo}.${clave}`, ...datos }]),
);
const tabla = (grupo, pagina, filas, datos = {}) => ({
  pagina, ...datos, filas: filas.map(fila => ({ ...fila, etiqueta: `CT.${grupo}.${fila.clave}` })),
});
const especialidadesGenerales = { pagina: 68, niveles: [1, 4, 8] };

export const CT = {
  // Atributos (p. 66).
  atributos: catalogo("Atributo", {
    fisico: { abreviatura: "CT.AbreviaturaAtributo.fisico", pagina: 66 },
    destreza: { abreviatura: "CT.AbreviaturaAtributo.destreza", pagina: 66 },
    inteligencia: { abreviatura: "CT.AbreviaturaAtributo.inteligencia", pagina: 66 },
    percepcion: { abreviatura: "CT.AbreviaturaAtributo.percepcion", pagina: 66 },
  }),
  // El asterisco indica especialidades. Los ejemplos son orientativos (pp. 69-71).
  habilidades: catalogo("Habilidad", {
    advertir: { atributo: "percepcion", pagina: 69 },
    armasDistancia: {
      atributo: "destreza", pagina: 69, especialidades: [
        "armasTradicionales", "armasFuegoCortas", "armasFuegoLargas",
      ],
    },
    artes: {
      atributo: "percepcion", pagina: 69,
      especialidades: ["musica", "pintura", "literatura", "escultura", "cine", "arquitectura"],
    },
    atletismo: { atributo: "fisico", pagina: 69, especialidades: [] },
    callejeo: { atributo: "percepcion", pagina: 69 },
    cienciaTorcida: {
      atributo: "inteligencia", pagina: 69,
      especialidades: ["telon", "tiempo", "totem", "traba", "trance", "transformacion", "transparencia", "trazo"],
    },
    cuerpoACuerpo: {
      atributo: "fisico", pagina: 70, especialidades: [
        "armasBlancasCortas", "armasBlancasLargas", "armasImprovisadas", "combateSinArmas",
      ],
    },
    comercio: { atributo: "inteligencia", pagina: 70 },
    conducir: {
      atributo: "destreza", pagina: 70, especialidades: [
        "agricolas", "avionesLigeros", "avionesPesados", "barcasYates", "grandesBarcos",
        "deConstruccion", "motocicletas", "terrestresCarga", "trenes", "turismos",
      ],
    },
    conviccion: { atributo: "inteligencia", pagina: 70 },
    documentacion: { atributo: "percepcion", pagina: 70 },
    electromecanica: {
      atributo: "destreza", pagina: 70,
      especialidades: ["albanileria", "automocion", "electricidad", "mecanica", "seguridad"],
    },
    humanidades: {
      atributo: "inteligencia", pagina: 70, especialidades: [
        "arqueologia", "filologia", "filosofia", "sociologia", "mitologia", "ocultismo", "politica", "teologia",
      ],
    },
    informatica: { atributo: "inteligencia", pagina: 70 },
    leyes: { atributo: "inteligencia", pagina: 70 },
    naturaleza: {
      atributo: "inteligencia", pagina: 71,
      especialidades: ["astronomia", "botanica", "ecologia", "fisica", "geologia", "quimica", "zoologia"],
    },
    noticias: { atributo: "percepcion", pagina: 71 },
    salud: {
      atributo: "inteligencia", pagina: 71,
      especialidades: ["farmacologia", "fisioterapia", "medicina", "psicologia", "veterinaria"],
    },
    sigilo: { atributo: "destreza", pagina: 71 },
  }),
  // Virtudes (p. 72).
  virtudes: catalogo("Virtud", {
    vagabundo: { pagina: 72 }, valiente: { pagina: 72 }, valioso: { pagina: 72 },
    veloz: { pagina: 72 }, ventajista: { pagina: 72 }, versatil: { pagina: 72 },
    vidente: { pagina: 72 }, vital: { pagina: 72 }, virtuoso: { pagina: 72 },
    voluntarioso: { pagina: 72 },
  }),
  personaje: {
    atributos: { paginas: [66, 67], puntos: 25, minimo: 1, minimoHabitual: 3, maximo: 10 },
    nivelInicial: 0, // p. 67
    especialidades: especialidadesGenerales,
    versatil: { pagina: 72, pasos: [5, 6], habilidadesPorPaso: 4 },
    derivados: {
      pagina: 71,
      defensaFisica: { habilidad: "cuerpoACuerpo", bono: 5 },
      defensaMental: { habilidad: "conviccion", bono: 5 },
      iniciativa: { habilidad: "atletismo", bono: 5 },
      vida: { atributo: "fisico", multiplicador: 2, bono: 10, bonoVital: 15, paginaVital: 72 },
      voluntad: { atributo: "inteligencia", multiplicador: 4, multiplicadorVoluntarioso: 5, paginaVoluntarioso: 72 },
    },
    nudosPersonales: 2, // pp. 73 y 99
  },
  tiradas: {
    dadoObjetivo: { paginas: [80, 81], indices: { bajo: 0, medio: 1, alto: 2 } },
    accion: { paginas: [80, 82], dados: 3, caras: 10, margenCritico: 10 },
    pifia: { pagina: 82, objetivo: 1, siguienteMaximo: 5 },
    apuesta: { pagina: 83, normal: 1, especial: 3 },
  },
  impacto: {
    caras: 6, // p. 84
    formulaMinima: "1d6", // p. 86 y D5
    dadosExtraFueraConflicto: 1, // pp. 87 y 89
    margenPorDadoEnConflicto: 10, // p. 95 y D2
  },
  salud: {
    vida: { pagina: 87, umbralInhabilitado: 0 },
    hemorragia: { pagina: 87, dificultadBase: 10 },
    curacion: { pagina: 88, diaria: 1, reposo: 2, intentosPorDia: 1, caras: 6 },
    horror: { paginas: [89, 90], modoPorDefecto: "horrorTira" },
    trastornos: { paginas: [90, 91, 92], umbralVoluntad: 0, crucesParaPerderPj: 3, sesionesParaBorrar: 2 },
    terapia: { pagina: 91, intentosPorSesion: 1, normal: 2, critico: 3 },
  },
  experiencia: {
    porHora: { pagina: 102, minimo: 1, maximo: 3 },
    habilidad: { pagina: 102, limite: 10 },
    gastos: { pagina: 103, virtud: 10, mejorarNudo: 6, crearNudo: 12 },
  },
  // Glosario 1.9. Sectarios y emisarios según D13.
  categoriasPnj: catalogo("CategoriaPnj", {
    humano: { tipoRival: "humanos", pagina: 125 },
    sectario: { tipoRival: "humanos", pagina: 126 },
    emisario: { tipoRival: "centinelasEmisarios", pagina: 126 },
    esperpento: { tipoRival: "esperpentos", pagina: 127 },
    bestia: { tipoRival: "bestias", pagina: 128 },
    centinela: { tipoRival: "centinelasEmisarios", pagina: 129 },
    principe: { tipoRival: "principes", pagina: 53 },
    monarca: { tipoRival: "monarcas", pagina: 34 },
  }),
  pnj: { pagina: 125, defensaFisica: 14, defensaMental: 14, iniciativa: 14, vida: 18, voluntad: 16 },
  cienciaTorcida: {
    pagina: 113,
    gastoFallo: 1,
    ajustePorDefecto: "cadaTres",
    especialidades: {
      cadaTres: { pagina: 113, nivelMinimo: 1, intervalo: 3 },
      general: especialidadesGenerales,
    },
  },
  formasCienciaOscura: catalogo("Forma", {
    obstaculo: { pagina: 108, rituales: 3 },
    ofuscacion: { pagina: 108, paginaFin: 109, rituales: 3 },
    ocaso: { pagina: 109, paginaFin: 110, rituales: 3 },
    odio: { pagina: 110, rituales: 3 },
    opresion: { pagina: 111, rituales: 3 },
    oasis: { pagina: 112, rituales: 3 },
  }),
  // Guías de gasto y dificultad. El efecto narrativo corresponde al compendio CT-C3.
  poderes: catalogo("Poder", {
    telon: {
      pagina: 114,
      recupera: "inicioSesionSiInactivo",
      efectos: [
        { gasto: 2, dificultad: dificultadNumerica(10) },
        { gasto: 3, dificultad: dificultadNumerica(16) },
        { gasto: 4, dificultad: dificultadNumerica(17) },
        { gasto: 6, dificultad: dificultadNumerica(20) },
      ],
    },
    tiempo: {
      pagina: 115,
      recupera: "inicioSesion",
      efectos: [
        { gasto: 2, dificultad: dificultadNumerica(10) },
        { gasto: 4, dificultad: dificultadNumerica(15) },
        { gasto: 5, dificultad: dificultadNumerica(17) },
        { gasto: 6, dificultad: dificultadNumerica(20) },
      ],
    },
    totem: {
      pagina: 116,
      recupera: "alAgotarObjeto",
      efectos: [
        { gasto: 1, dificultad: dificultadNumerica(15), permanente: false, puntosPorUso: 2 },
        { gasto: 6, dificultad: dificultadNumerica(15), permanente: true, usosPorSesion: 1 },
        { gasto: 8, dificultad: dificultadNumerica(18), permanente: true, usosPorSesion: 2 },
      ],
    },
    traba: {
      pagina: 117,
      recupera: "nocheDescanso",
      efectos: [
        { gasto: 2, dificultad: dificultadVariable("defensaMental") },
        { gasto: 5, dificultad: dificultadVariable("defensaMental") },
        { gasto: 8, dificultad: dificultadVariable("horror") },
        { gasto: 10, dificultad: dificultadVariable("defensaMental") },
      ],
    },
    trance: {
      pagina: 118,
      recupera: "nocheDescanso",
      rondas: 1,
      efectos: [
        { gasto: 2, dificultad: dificultadNumerica(10), impactoEspiritu: "1d6", dificultadHorror: 15 },
        { gasto: 3, dificultad: dificultadNumerica(15), impactoEspiritu: "1d6", dificultadHorror: 18 },
        { gasto: 5, dificultad: dificultadNumerica(20), impactoEspiritu: "1d6+1", dificultadHorror: 20 },
        { gasto: 8, dificultad: dificultadNumerica(25), impactoEspiritu: "1d6+1", dificultadHorror: 25 },
      ],
    },
    transformacion: {
      pagina: 119,
      recupera: { fisica: "nocheDescanso", sueno: "alDespertar" },
      efectos: [
        { gasto: 2, dificultad: dificultadNumerica(10) },
        { gasto: 5, dificultad: dificultadNumerica(10, 20) },
        { gasto: 6, dificultad: dificultadNumerica(15, 20), dadosExtraImpacto: 1 },
        { gasto: 8, dificultad: dificultadNumerica(15, 20) },
        { gasto: 8, dificultad: dificultadNumerica(25) },
      ],
    },
    transparencia: {
      pagina: 120,
      recupera: { temporal: "alIrseBlanco", permanente: "nocheDescanso" },
      efectos: [
        { gasto: 2, dificultad: dificultadVariable("defensaMental") },
        { gasto: 5, dificultad: dificultadVariable("mayorDefensaHorror") },
        { gasto: 8, dificultad: dificultadVariable("defensaMental") },
        { gasto: 12, dificultad: dificultadVariable("mayorDefensaHorror") },
      ],
    },
    trazo: {
      pagina: 121,
      recupera: "alBorrarTrazo",
      duracionMaximaAnos: 1,
      efectos: [
        { gasto: 1, dificultad: dificultadNumerica(10) },
        { gasto: 3, dificultad: dificultadVariable("horrorElegido") },
        { gasto: 5, dificultad: dificultadVariable("horrorElegido") },
        { gasto: 8, dificultad: dificultadNumerica(20) },
      ],
    },
  }),
  tablas: {
    reparto: tabla("PasoReparto", 67, [
      { clave: "paso1", nivel: 6, cantidad: 1 }, { clave: "paso2", nivel: 5, cantidad: 2 },
      { clave: "paso3", nivel: 4, cantidad: 2 }, { clave: "paso4", nivel: 3, cantidad: 2 },
      { clave: "paso5", nivel: 2, cantidad: 3 }, { clave: "paso6", nivel: 1, cantidad: 3 },
    ], { pasosCienciaTorcida: [5, 6] }),
    dificultad: tabla("Dificultad", 79, [
      { clave: "facil", dificultad: 10 },
      { clave: "moderada", dificultad: 15 },
      { clave: "normal", dificultad: 18 },
      { clave: "dificil", dificultad: 20 },
      { clave: "muyDificil", dificultad: 25 },
      { clave: "casiImposible", dificultad: 30 },
    ]),
    riesgo: tabla("Riesgo", 85, [
      { clave: "leve", formula: "1d6" },
      { clave: "moderado", formula: "1d6+2" },
      { clave: "serio", formula: "2d6+1" },
      { clave: "grave", formula: "3d6" },
    ]),
    distancia: tabla("Distancia", 85, [
      { clave: "inmediata", dificultad: 10 },
      { clave: "corta", dificultad: 15 },
      { clave: "media", dificultad: 20 },
      { clave: "larga", dificultad: 25 },
    ]),
    armas: tabla("Arma", 86, [
      { clave: "desarmado", formula: "1d6", ejemplos: ["desarmados", "tentaculos"] },
      { clave: "ligera", formula: "1d6+1", ejemplos: ["barraHierro", "cuchillo", "dardos", "garras", "cuernos"] },
      { clave: "pesada", formula: "1d6+2", ejemplos: ["hacha", "sierraMecanica"] },
      { clave: "pistola", formula: "2d6", ejemplos: ["revolver", "pistola", "subfusil"] },
      { clave: "rifle", formula: "2d6+2", ejemplos: ["escopeta", "rifle", "ametralladora"] },
      { clave: "explosivo", formula: "3d6", ejemplos: ["granada", "cartuchoDinamita", "mina", "lanzallamas", "lanzacohetes"] },
    ]),
    progresion: tabla("Progresion", 88, [
      { clave: "hasta5", maximo: 5, formula: "1d6" },
      { clave: "de6a10", maximo: 10, formula: "1d6+2" },
      { clave: "de11a15", maximo: 15, formula: "2d6" },
      { clave: "de16a20", maximo: 20, formula: "2d6+2" },
    ]),
    horror: tabla("Horror", 90, [
      {
        clave: "h5", horror: 5, formula: "1d6",
        ejemplos: ["hallazgoRestos", "atrapado", "fenomenoConocido"],
      },
      {
        clave: "h10", horror: 10, formula: "1d6+2",
        ejemplos: ["fenomenoDesconocido", "palizaAmigo", "cienciaOscura"],
      },
      {
        clave: "h15", horror: 15, formula: "2d6",
        ejemplos: ["muerteNino", "masacre"],
      },
      {
        clave: "h20", horror: 20, formula: "2d6+2",
        ejemplos: ["muerteSerQuerido", "tortura"],
      },
    ]),
    perdidasTrastorno: tabla("PerdidaTrastorno", 92, [
      { clave: "virtud" },
      { clave: "nudoAbierto", desde: "abierto", hasta: "cerrado" },
      { clave: "nudoEntornado", desde: "entornado", hasta: "quemado" },
      { clave: "objetoEsencial", opciones: ["perder", "destruir"] },
      { clave: "habilidad", puntos: 3 },
      { clave: "atributo", puntos: 1 },
    ]),
    tipoRival: tabla("TipoRival", 96, [
      { clave: "humanos", rondas: 2, paraGanar: { pj: "siempre" } },
      { clave: "esperpentos", rondas: 2, paraGanar: { pj: 1, rival: 2 } },
      { clave: "bestias", rondas: 2, desempate: 1, paraGanar: { pj: 2, rival: 2 } },
      { clave: "centinelasEmisarios", rondas: 3, paraGanar: { pj: 2, rival: 2 } },
      { clave: "principes", rondas: 4, desempate: 1, paraGanar: { pj: 3, rival: 3 } },
      { clave: "monarcas", rondas: 5, paraGanar: { pj: 4, rival: 2 } },
      { clave: "pj", pagina: 97, rondas: null, rondasImpares: true, paraGanar: "mayoria" },
    ], { paginaFin: 97 }),
    curioseo: tabla("EstadoNudo", 101, [
      { clave: "abierto", dificultad: 10, impacto: "1d6+2", porPj: false, rondas: 2, paraGanar: "siempre" },
      { clave: "entornado", dificultad: 15, impacto: "2d6", porPj: false, rondas: 2, paraGanar: 1 },
      { clave: "cerrado", dificultad: 20, impacto: "1d6", porPj: true, rondas: 3, paraGanar: 2 },
      { clave: "quemado", dificultad: 25, impacto: "1d6+2", porPj: true, rondas: 3, paraGanar: 2 },
    ]),
  },
  nudos: { paginas: [99, 100, 101], carasAlQuemar: 6, usosVagabundoPorSesion: 1 },
};
