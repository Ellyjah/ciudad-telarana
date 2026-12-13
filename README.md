# Ciudad Telaraña para Foundry VTT

Sistema no oficial para jugar a *Ciudad Telaraña*, de Jacobo Peña Conversa, en Foundry VTT V13. *Ciudad Telaraña* es un juego de terror urbano derivado de Rápido y Fácil 3.0. Interfaz en castellano.

**Estado:** en desarrollo, con las reglas del manual preliminar. Todavía no hay versión instalable.

## Instalación

Requiere Foundry VTT V13.

Cuando se publique la primera versión, se instalará desde «Sistemas de juego → Instalar sistema» pegando la URL del manifiesto, que se indicará aquí.

El manual no se incluye: hace falta tenerlo para jugar.

## Qué incluye

- **Generador de personajes.** Sigue los pasos de creación del manual (pp. 66-73): atributos, niveles de habilidad, especialidades, virtud y Nudos. La hoja de personaje empieza en blanco.
  - La DJ abre el generador desde la pestaña de Actores.
  - Los jugadores, solo si la DJ lo activa y los autoriza en la configuración del sistema. La DJ tiene que estar conectada: es su cliente quien crea el personaje.
- **Hoja de personaje.**
  - Atributos, las 19 habilidades con su puntuación, especialidades y poderes de Ciencia Torcida.
  - Vida, Voluntad, defensas e Iniciativa calculadas solas.
  - Virtud, trastornos, equipo y experiencia. Subir habilidades y cambiar o recuperar la virtud (10 PX) cobran la experiencia solos.
  - Ciencia Torcida: un poder fallado cuesta 1 de Voluntad; con éxito, la DJ fija el gasto desde el mensaje. Lo gastado queda anotado en la hoja: «Nueva sesión» devuelve lo que se recupera al empezar la sesión, y lo demás lo devuelve la DJ con el botón «Recuperar» cuando se cumple la condición del poder.
- **Tiradas.**
  - Desde la hoja: 3d10 con el dado medio, alto o bajo según las condiciones, más la puntuación, y apuesta de Voluntad.
  - El mensaje del chat muestra los dados, el dado elegido, las explosiones, el crítico y la pifia.
- **Impacto y daño.**
  - El impacto se tira desde el mensaje de la acción, con armas, riesgo, progresión o una fórmula libre. La casilla de protección solo la ve la DJ.
  - El daño se reparte desde el chat entre los blancos marcados. Pueden repartirlo quien tiró y la DJ; lo aplica siempre el cliente de la DJ, que debe estar conectada.
  - El sistema marca solo cuándo un personaje queda inhabilitado o muere y la hemorragia.
- **Horror y Voluntad:** tirada de Horror; con la Voluntad a 0, trastornos y, la tercera vez, el aviso de que el personaje pasa a la DJ.
- **Recuperación:**
  - descanso;
  - curación (Inteligencia + Salud contra la Vida actual);
  - terapia (una vez por sesión);
  - cortar una hemorragia;
  - quemar un Nudo.
- **PNJ:** hoja con sus habilidades, impacto propio, Horror y Ciencia Oscura; tiradas desde la hoja.
- **Crisálida** (el grupo):
  - miembros y Nudos con sus estados;
  - experiencia común;
  - la virtud Vagabundo;
  - el botón «Nueva sesión» de la DJ.
  - El peligro de un Nudo cerrado se guarda en un diario que solo ve la DJ.
- **Conflictos** (pp. 93-98), desde el registro de combates:
  - bandos y objetivos;
  - Iniciativa cada ronda;
  - turnos en los que cada jugador actúa desde su cliente; la DJ conectada registra cada acción;
  - ataque físico contra la Defensa física del rival o contra una distancia; el Horror de una criatura como ataque mental;
  - apoyar (con Valioso) y entorpecer;
  - impacto por bando, tipos de rival, tres o más bandos y sacrificio final (el personaje muere y su bando gana la ronda);
  - las tiradas privadas (también la Iniciativa) y los tokens ocultos no se muestran a los jugadores; con Iniciativa privada solo se ve el orden.
- **Curioseos** (p. 101): conflicto contra un Nudo, que cambia de estado al terminar.

## Ajustes del mundo

| Ajuste | Por defecto | Para qué |
|---|---|---|
| Tirada de Horror | Tira el Horror contra la Defensa mental (p. 89) | El ejemplo de la p. 90 hace tirar al personaje; se puede elegir esa forma |
| Especialidades de Ciencia Torcida | Una más por cada 3 puntos (p. 113) | La p. 68 da las especialidades a los niveles 1, 4 y 8 |
| Límite de 10 en las habilidades | Al nivel | La p. 102 no aclara si es el nivel o la puntuación total |
| Usar el dado de arma en conflictos | Desactivado | Si se activa, los ataques físicos de un conflicto pueden usar la fórmula del arma en lugar de la progresión |
| Generador de personajes | Solo la DJ | Activarlo para jugadores y elegir quiénes pueden usarlo |
| Tema de las hojas (de cada usuario) | Claro | Hojas, ventanas y diarios en claro aunque Foundry esté en oscuro; se puede elegir el oscuro |

## Criterios propios

El manual es una versión preliminar. Donde no dice algo o se contradice, el sistema sigue estos criterios. Se revisarán cuando salga la versión definitiva.

**No están en el manual (criterio nuestro):**

- **Pifia con el dado alto.** Si el dado alto es un 1, los tres dados son 1: es pifia. El manual solo explica la pifia con el dado medio y el bajo.
- **Contador de trastornos.** Cuenta las veces que la Voluntad llega a 0. Borrar un trastorno no lo hace bajar.
- **Valioso.** Al apoyar, da al aliado una fuente más de dado alto.

**Lecturas de huecos o contradicciones del manual:**

- **Impacto en conflicto:**
  - una sola tirada de impacto por acción con éxito, con +1d6 por cada 10 puntos de margen;
  - los personajes y los PNJ humanos usan la tabla de progresión; las criaturas, el impacto de su ficha;
  - si la acción es un ataque, ese total es también el daño.
- **Progresión del impacto:** manda la tabla de la p. 88 sobre su ejemplo.
- **Protección:** baja la fórmula una fila en su tabla, con un mínimo de 1d6, antes de tirar.
- **Monarcas y Príncipes:** no tienen Vida ni Voluntad. Su impacto cuenta para la ronda, pero no reciben daño.
- **Sectarios que no son Emisarios:** cuentan como rivales humanos.
- **Iniciativa de los PNJ:** tiran como los personajes: 3d10 con el dado medio, más el valor de su ficha.
- **Condiciones de dado alto y bajo:** cada fuente cuenta una; gana la mayoría y el empate deja el dado medio.
- **Apoyo:** solo a un aliado que aún no ha actuado en la ronda.
- **Ventajista:** vale en la ronda que, al empezar, es la última posible.
- **Empate de impacto en una ronda:** nadie la gana. Si con eso el conflicto no se decide, se juega otra ronda.
- **Empates que el manual no resuelve:** los resuelve la DJ. Por ejemplo, entre bandos empatados a menor impacto o en un curioseo.
- **Superar o igualar:** contra las defensas, en el Horror y en la terapia (que debe superar la Voluntad actual, pp. 91 y 157) hay que superar; contra las demás dificultades y las distancias basta igualar.
- **Atributo de una habilidad:** cambiarlo vale para las tiradas; la Defensa física, la Defensa mental y la Iniciativa se calculan siempre con el atributo habitual (pp. 69 y 71).
- **Recuperar Vida y Voluntad:** no se pasa del máximo.
- **La casilla «Equipación»** de la hoja es un campo libre, sin efecto.
- **Especialidades de Atletismo:** el manual no las enumera; son un campo libre y opcional.
- **Curación:** una vez al día; el sistema no lleva la cuenta de los días de juego, así que lo vigila la DJ.

## Créditos

- *Ciudad Telaraña*: Jacobo Peña Conversa (autor) y Antonio Espuch (arte y diseño).
- Sistema de juego derivado de Rápido y Fácil 3.0, de la comunidad RyF.
- Algunas ideas de código proceden de [ryf](https://github.com/mfventura/ryf), de Ventura (CC BY-SA 4.0).
- Fuente Instrument Sans, de The Instrument Sans Project Authors, bajo la [SIL Open Font License 1.1](fonts/OFL.txt).

Este repositorio contiene solo el código del sistema. No incluye el manual, sus ilustraciones ni su maquetación.

## Licencia

[Creative Commons Reconocimiento-CompartirIgual 4.0 Internacional (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Ver `LICENSE`. El manual preliminar de *Ciudad Telaraña* se publica bajo CC BY-SA sin indicar versión (p. 6); este sistema usa la 4.0.

## Para desarrollar

| Ruta | Contenido |
|---|---|
| `system.json` | Manifiesto del sistema |
| `module/ciudad-telarana.mjs` | Punto de entrada, ajustes y ganchos |
| `module/config.mjs` | Tablas y números del manual, cada uno con su página |
| `module/rules/` | Reglas puras, sin Foundry: dados, impacto, salud, personaje, conflicto y Nudos |
| `module/data/` | Claves y modelos de datos de actores e ítems |
| `module/documents/` | Clases de documento |
| `module/sheets/` | Hojas de actores e ítems |
| `module/tiradas/` | Diálogos y mensajes de las tiradas: acción, impacto, daño, Horror y Nudos |
| `module/conflicto/` | Gestor y ventana de los conflictos y curioseos |
| `module/crisalida/` | Gestión de la Crisálida |
| `module/generador/` | Generador de personajes y su acceso para jugadores |
| `templates/` | Plantillas Handlebars |
| `lang/es.json` | Textos de la interfaz. Foundry en inglés también los carga: el sistema solo existe en castellano |
| `styles/` y `fonts/` | Paleta, estilos y la fuente con su licencia |
| `tests/` | Pruebas de las reglas: `npm test` (Node 24, sin dependencias) |
