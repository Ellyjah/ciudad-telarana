# Ciudad Telaraña para Foundry VTT

Sistema no oficial para jugar a *Ciudad Telaraña* en Foundry VTT V13. Interfaz en castellano.

**Estado:** en desarrollo. Todavía no hay versión instalable.

## Créditos

- *Ciudad Telaraña*: Jacobo Peña Conversa (autor) y Antonio Espuch (arte y diseño).
- Sistema de juego derivado de Rápido y Fácil 3.0, de la comunidad RyF.
- Algunas ideas de código proceden de [ryf](https://github.com/mfventura/ryf), de Ventura (CC BY-SA 4.0).
- Fuente Instrument Sans, de The Instrument Sans Project Authors, bajo la [SIL Open Font License 1.1](fonts/OFL.txt).

Este repositorio contiene solo el código del sistema. No incluye el manual, sus ilustraciones ni su maquetación.

## Estructura

| Ruta | Contenido |
|---|---|
| `system.json` | Manifiesto del sistema |
| `module/ciudad-telarana.mjs` | Punto de entrada |
| `module/config.mjs` | Tablas y números del manual, cada uno con su página |
| `module/generador/` | Generador de personajes: datos y validación sin Foundry (`datos.mjs`) y ventana de pasos (`generador.mjs`) |
| `module/rules/` | Reglas puras sin Foundry: `dice.mjs`, `impacto.mjs`, `salud.mjs`, `personaje.mjs`, `conflicto.mjs` y `nudos.mjs` |
| `tests/` | Pruebas de `config.mjs` y de las reglas: `npm test` (Node 24, sin dependencias) |
| `module/data/` | Claves del contrato (`claves.mjs`) y modelos de datos de actores e ítems |
| `module/documents/` | Clases de documento (`CTItem`: qué ítems admite cada actor) |
| `module/sheets/` | Hojas de actores e ítems |
| `lang/es.json` | Textos de la interfaz (también se cargan con Foundry en inglés: el sistema solo existe en castellano) |
| `styles/` | Paleta de colores y estilos |
| `fonts/` | Fuente Instrument Sans y su licencia |

## Licencia

[Creative Commons Reconocimiento-CompartirIgual 4.0 Internacional (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/deed.es), la misma licencia que *Ciudad Telaraña* y Rápido y Fácil. Ver `LICENSE`.
