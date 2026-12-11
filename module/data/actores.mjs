/**
 * Ciudad Telaraña: modelos de datos de los actores pj, pnj y crisalida (CT-15, CONTRATOS 4).
 * Solo se guardan los datos de base: los derivados los calcula personaje.mjs (CT-16).
 */
import { ATRIBUTOS, HABILIDADES, PODERES, RECUPERACIONES, CATEGORIAS_PNJ, TIPOS_RIVAL, FORMAS } from "./claves.mjs";
import { entero, enteroNulo, clave, claveNula, formulaNula, texto } from "./campos.mjs";
import { CT } from "../config.mjs";

const { SchemaField, StringField, BooleanField, HTMLField, ArrayField, SetField, DocumentUUIDField, FilePathField } = foundry.data.fields;

/** PJ: Persona Jodida (CONTRATOS 4.1). La hoja base sale en blanco (D22). */
export class PjData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const atributos = Object.fromEntries(ATRIBUTOS.map((a) => [a, new SchemaField({
      valor: enteroNulo(null, { min: 1, max: 10 })
    })]));
    const habilidades = Object.fromEntries(Object.entries(HABILIDADES).map(([k, h]) => [k, new SchemaField({
      nivel: entero(0, { min: 0, max: 10 }),
      atributo: clave(ATRIBUTOS, h.atributo),
      especialidades: new ArrayField(k === "cienciaTorcida" ? clave(PODERES, "telon") : new StringField({ required: true, blank: false }))
    })]));
    return {
      concepto: texto(),
      ocupacion: texto(),
      descripcion: new HTMLField(),
      equipoPersonal: new HTMLField(),
      equipacion: texto(),
      atributos: new SchemaField(atributos),
      habilidades: new SchemaField(habilidades),
      vida: new SchemaField({ valor: enteroNulo() }),
      voluntad: new SchemaField({ valor: enteroNulo() }),
      salud: new SchemaField({
        heridaMayor: entero(0, { min: 0 }),
        sangrando: new BooleanField()
      }),
      trastornos: new SchemaField({
        veces: entero(0, { min: 0, max: 3 }),
        perdido: new BooleanField()
      }),
      cienciaGastada: new ArrayField(new SchemaField({
        poder: clave(PODERES, "telon"),
        cantidad: entero(0, { min: 0 }),
        recupera: clave(RECUPERACIONES, "inicioSesion"),
        nota: texto()
      })),
      experiencia: entero(0, { min: 0 }),
      sesion: new SchemaField({ ultimaTerapia: enteroNulo() })
    };
  }
}

/** PNJ: Persona no tan Jodida (CONTRATOS 4.2). Valores por defecto: «Humanos», p. 125. */
export class PnjData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const { defensaFisica, defensaMental, iniciativa, vida, voluntad } = CT.pnj;
    return {
      categoria: clave(CATEGORIAS_PNJ, "humano"),
      tipoRival: claveNula(TIPOS_RIVAL),
      defensaFisica: entero(defensaFisica),
      defensaMental: entero(defensaMental),
      iniciativa: entero(iniciativa),
      vida: new SchemaField({ valor: enteroNulo(vida), max: enteroNulo(vida) }),
      voluntad: new SchemaField({ valor: enteroNulo(voluntad), max: enteroNulo(voluntad) }),
      habilidades: new ArrayField(new SchemaField({
        clave: claveNula(Object.keys(HABILIDADES)),
        nombre: texto(),
        puntuacion: entero(0)
      })),
      horror: new SchemaField({ valor: enteroNulo(), impacto: formulaNula() }),
      impactoAtaque: formulaNula(),
      ataqueEspecial: new HTMLField(),
      formasCienciaOscura: new SetField(clave(FORMAS, "obstaculo")),
      notas: new HTMLField()
    };
  }
}

/** Crisálida: el grupo de PJ (CONTRATOS 4.3, D6). */
export class CrisalidaData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      miembros: new SetField(new DocumentUUIDField({ type: "Actor" })),
      sesionActual: entero(0, { min: 0 }),
      mapa: new FilePathField({ categories: ["IMAGE"], nullable: true, initial: null }),
      notas: new HTMLField()
    };
  }
}
