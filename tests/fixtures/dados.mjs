import assert from "node:assert/strict";

/** Cada entrada fija las caras y el valor. Comprueba también el consumo exacto. */
export function dadosFijos(...lanzamientos) {
  let usados = 0;
  return {
    rng(caras) {
      assert.ok(usados < lanzamientos.length, "Se pidió un dado adicional");
      const [carasEsperadas, valor] = lanzamientos[usados++];
      assert.equal(caras, carasEsperadas);
      return valor;
    },
    comprobar() {
      assert.equal(usados, lanzamientos.length, "Quedaron dados sin tirar");
    },
  };
}
