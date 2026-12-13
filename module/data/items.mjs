/**
 * Ciudad Telaraña: modelos de datos de los siete tipos de ítem (CT-15, CONTRATOS 5).
 */
import {
  ATRIBUTOS, HABILIDADES, VIRTUDES, CATEGORIAS_ARMA, HABILIDADES_ARMA, PODERES, FORMAS,
  RECUPERACIONES, RECUPERACION_POR_PODER, TIPOS_DIFICULTAD_PODER, ESTADOS_NUDO, TIPOS_NUDO
} from "./claves.mjs";
import { entero, enteroNulo, clave, claveNula, formulaNula, texto } from "./campos.mjs";

const { SchemaField, StringField, BooleanField, HTMLField, ArrayField, DocumentUUIDField } = foundry.data.fields;

/** Habilidad inventada por la mesa (p. 69); las 19 del manual están en el PJ. */
export class HabilidadData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      atributo: clave(ATRIBUTOS, "inteligencia"),
      nivel: entero(0, { min: 0, max: 10 }),
      conEspecialidades: new BooleanField(),
      especialidades: new ArrayField(new StringField({ required: true, blank: false })),
      descripcion: new HTMLField()
    };
  }
}

/** Virtud, o trastorno si `negativa` (D7). */
export class VirtudData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      clave: claveNula(VIRTUDES),
      negativa: new BooleanField(),
      usadaSesion: new BooleanField(),
      habilidadElegida: claveNula(Object.keys(HABILIDADES)),
      descripcion: new HTMLField()
    };
  }
}

export class ArmaData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      categoria: clave(CATEGORIAS_ARMA, "desarmado"),
      formula: formulaNula(),
      habilidad: clave(HABILIDADES_ARMA, "cuerpoACuerpo"),
      especialidad: texto(),
      descripcion: new HTMLField()
    };
  }
}

export class EquipoData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      cantidad: entero(1, { min: 0 }),
      descripcion: new HTMLField()
    };
  }
}

/** Capacidad especial de un PNJ que no es una habilidad (p. ej. Transfiguración, p. 129): valor de tirada propio y descripción (D35). */
export class CapacidadData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      valor: entero(0),
      impacto: new BooleanField({ initial: true }), // v1.3: si su tirada ofrece «Tirar impacto»
      descripcion: new HTMLField()
    };
  }
}

/** Un efecto de Ciencia Torcida. */
export class PoderData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      poder: clave(PODERES, "telon"),
      gasto: entero(1, { min: 0 }),
      dificultad: new SchemaField({
        tipo: clave(TIPOS_DIFICULTAD_PODER, "numero"),
        valor: enteroNulo(10),
        valorAjeno: enteroNulo()
      }),
      recupera: clave(RECUPERACIONES, RECUPERACION_POR_PODER.telon),
      efecto: new HTMLField()
    };
  }

  /** Si no se indica cuándo se recupera la Voluntad, se toma la del poder. */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (data.system?.recupera === undefined) this.parent.updateSource({ "system.recupera": RECUPERACION_POR_PODER[this.poder] });
  }
}

/** Ritual de Ciencia Oscura. Sin automatizar. */
export class RitualData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      forma: clave(FORMAS, "obstaculo"),
      ritual: new HTMLField(),
      efecto: new HTMLField()
    };
  }
}

/** Nudo (D6). El peligro va en un diario de la DJ: aquí solo su UUID. */
export class NudoData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      estado: clave(ESTADOS_NUDO, "abierto"),
      tipo: clave(TIPOS_NUDO, "comun"),
      creadoPor: new DocumentUUIDField({ type: "Actor", nullable: true, initial: null }),
      ubicacion: texto(),
      descripcion: new HTMLField(),
      peligroUuid: new DocumentUUIDField({ type: "JournalEntry", nullable: true, initial: null }),
      pendiente: new BooleanField()
    };
  }
}
