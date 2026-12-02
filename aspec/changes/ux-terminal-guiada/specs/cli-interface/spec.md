# Delta: CLI Interface — Terminal guiada

## MODIFIED Requirements

### Requirement: Interfaz de terminal única

El sistema SHALL presentar el juego como una terminal CLI (estilo Candy Box) con una única salida de consola (scrollback) y una única entrada de comandos, en lugar de paneles de botones. Las ayudas de entrada (objetivo persistente y sugerencias contextuales) SHALL mostrar información y completar el texto, pero SHALL NOT ejecutar acciones: toda acción se ejecuta únicamente al enviar un comando escrito.

#### Scenario: Toda la interacción ocurre en la terminal

- **WHEN** el jugador usa el juego
- **THEN** el estado y las acciones se muestran como texto en la salida de consola
- **AND** las acciones se ejecutan escribiendo comandos en la entrada

#### Scenario: Las sugerencias no ejecutan acciones

- **WHEN** el jugador hace clic en una sugerencia de comando
- **THEN** el input se rellena con ese comando
- **AND** no se ejecuta ninguna acción ni se agrega nada al scrollback hasta que el jugador envíe el comando

#### Scenario: El objetivo no es un panel de botones

- **WHEN** el jugador ve el objetivo persistente
- **THEN** el objetivo es texto informativo derivado del estado
- **AND** no existe ningún control en el objetivo que ejecute una acción

### Requirement: Barra de estado en vivo

El sistema SHALL mostrar una barra de estado persistente dentro de la terminal con el café, el CPS, el acto (con su progreso) y la vida actual/máxima del jugador, que se actualiza automáticamente sin que el jugador escriba ningún comando. En pantallas de 390×844 la barra SHALL poder ocupar dos líneas sin scroll horizontal.

#### Scenario: El contador sube solo

- **WHEN** el juego produce café de forma automática
- **THEN** la barra de estado muestra el café y el CPS actualizados
- **AND** no fue necesario escribir `status`

#### Scenario: La vida se ve siempre

- **WHEN** el jugador recibe daño o se cura
- **THEN** la barra de estado muestra la vida actual/máxima actualizada
- **AND** no fue necesario escribir `status` ni `mapa`

#### Scenario: La barra refleja el guardado cargado

- **WHEN** el jugador carga una partida existente
- **THEN** la barra de estado muestra el café, el CPS, el acto y la vida restaurados desde el primer render

### Requirement: Narración automática por eventos

El sistema SHALL imprimir en la terminal líneas de historia y estado de forma automática ante eventos de progresión, sin que el jugador escriba comandos, y SHALL evitar repetir líneas ya mostradas. El objetivo inicial SHALL mostrarse en el objetivo persistente y SHALL NOT imprimirse como una línea repetida del scrollback.

#### Scenario: Apertura de partida

- **WHEN** comienza una partida nueva
- **THEN** la terminal imprime la bienvenida y el objetivo persistente queda visible sobre el prompt
- **AND** no se imprime una segunda línea de objetivo en el scrollback

#### Scenario: Nuevo diálogo por umbral

- **WHEN** el café total cruza el umbral de un nuevo diálogo
- **THEN** la terminal imprime automáticamente la línea del nuevo diálogo

#### Scenario: Cambio de acto

- **WHEN** el jugador avanza al siguiente acto
- **THEN** la terminal imprime automáticamente el anuncio del nuevo acto
- **AND** lo imprime una sola vez por transición

#### Scenario: Boss disponible

- **WHEN** un boss pasa a estar disponible para enfrentar
- **THEN** la terminal lo anuncia automáticamente indicando su dungeon

#### Scenario: Sin repetición en reposo

- **WHEN** el juego corre varios segundos sin eventos de progresión
- **THEN** la terminal no agrega líneas repetidas de estado

## ADDED Requirements

### Requirement: Objetivo persistente con pasos y progreso

El sistema SHALL mostrar un objetivo siempre visible fuera del scrollback, derivado del estado de la partida, con el paso actual, los pasos completados y el progreso numérico hacia el próximo umbral y jefe. Se SHALL actualizar sin que el jugador escriba comandos y SHALL NOT imprimir líneas repetidas en el scrollback mientras el estado no cambie.

#### Scenario: Partida nueva

- **WHEN** comienza una partida sin café ni mejoras
- **THEN** el objetivo muestra el primer paso accionable: trabajar una vez
- **AND** enumera los pasos siguientes: comprar la Máquina Verde y juntar 3.600 de café para que aparezca Damián
- **AND** la cantidad de `work` que pide coincide con lo que el juego permite para comprar la primera máquina

#### Scenario: Primer trabajo completado

- **WHEN** el jugador escribe `work` una vez y obtiene 20 café
- **THEN** el objetivo marca el paso de trabajar como completado
- **AND** el paso actual pasa a ser comprar la Máquina Verde con su costo

#### Scenario: Máquina comprada

- **WHEN** el jugador compra la Máquina Verde
- **THEN** el objetivo marca la compra como completada
- **AND** muestra el progreso numérico hacia 3.600 de café total con el saldo actual, por ejemplo `(40/3.600)`

#### Scenario: Jefe disponible

- **WHEN** el café total alcanza el umbral del jefe del acto
- **THEN** el objetivo indica la mazmorra y el comando exacto para entrar
- **AND** el jefe se distingue como disponible

#### Scenario: Jefe derrotado

- **WHEN** el jugador derrota al jefe del acto
- **THEN** el objetivo pasa al acto siguiente con su nuevo umbral, su mazmorra y su jefe
- **AND** no conserva pasos del acto anterior

#### Scenario: Partida cargada

- **WHEN** el jugador abre una partida guardada
- **THEN** el objetivo se deriva del estado restaurado desde el primer render
- **AND** no repite la bienvenida ni el objetivo inicial

#### Scenario: Sin repetición en reposo

- **WHEN** el juego corre varios segundos sin cambios de estado
- **THEN** el objetivo no agrega líneas al scrollback

#### Scenario: Mobile 390×844

- **WHEN** el jugador abre el juego en una pantalla de 390×844
- **THEN** el objetivo se lee completo en una variante compacta
- **AND** no aparece scroll horizontal ni texto cortado

### Requirement: Sugerencias contextuales de comandos

El sistema SHALL mostrar, mientras el jugador escribe, una lista de comandos válidos para el acto y el estado, con una descripción de una línea por comando. `Tab` SHALL completar y las flechas SHALL recorrer las sugerencias; un hint visible SHALL indicar que `Tab` completa. La lista SHALL NOT ofrecer comandos bloqueados como si estuvieran disponibles, y si sus ítems son clickeables el clic SHALL solo rellenar el input.

#### Scenario: Filtrar mientras se escribe

- **WHEN** el jugador escribe las primeras letras de un comando
- **THEN** la lista muestra solo los comandos válidos que empiezan con ese texto
- **AND** cada ítem incluye una descripción breve de lo que hace

#### Scenario: Comandos bloqueados

- **WHEN** el acto actual todavía no habilitó un comando o una mazmorra
- **THEN** la sugerencia no lo presenta como disponible
- **AND** la ayuda lo muestra aparte, como “próximamente” y con su condición

#### Scenario: Completar con Tab

- **WHEN** el jugador presiona `Tab` con una sugerencia seleccionada
- **THEN** el input se completa con el comando sugerido
- **AND** `Tab` repetido recorre las sugerencias sin ejecutar nada

#### Scenario: Hint visible

- **WHEN** el jugador mira el prompt
- **THEN** ve un hint que dice “Tab completa”
- **AND** el placeholder del input se lee completo en desktop y en mobile

#### Scenario: Clic que solo rellena

- **WHEN** el jugador hace clic en una sugerencia
- **THEN** el comando se copia al input
- **AND** no se ejecuta hasta que el jugador lo envíe

#### Scenario: Sugerencias de argumentos

- **WHEN** el jugador escribe `comprar `, `explorar ` o `ayuda `
- **THEN** la lista sugiere mejoras, mazmorras o comandos, respectivamente
- **AND** no se listan comandos internos de desarrollo

### Requirement: Errores que reparan

El sistema SHALL responder a un comando vacío, desconocido o incompleto indicando qué escribir a continuación. `comprar`/`buy` sin argumento SHALL listar las mejoras con costo y si el café alcanza. Un comando desconocido SHALL sugerir el comando válido más cercano cuando exista. `pelear` sin enemigo activo SHALL distinguir si el jugador está fuera de una mazmorra o dentro y con un enemigo adyacente, y SHALL NOT responder “Usá explore” cuando el jugador ya está dentro de una mazmorra.

#### Scenario: Comando desconocido

- **WHEN** el jugador escribe un comando que no existe
- **THEN** la terminal lo dice y sugiere el comando válido más cercano cuando exista
- **AND** indica cómo ver todos los comandos

#### Scenario: Comprar sin argumento

- **WHEN** el jugador escribe `comprar` o `buy` sin nombre de mejora
- **THEN** la terminal lista las mejoras con su costo y si el café alcanza
- **AND** muestra un ejemplo de comando completo para comprar

#### Scenario: Enter vacío

- **WHEN** el jugador envía el input vacío
- **THEN** la terminal indica el primer comando para empezar y cómo ver la ayuda
- **AND** no agrega una línea de comando vacía al historial

#### Scenario: Pelear fuera de una mazmorra

- **WHEN** el jugador escribe `pelear` sin estar en una mazmorra
- **THEN** la terminal lo dice y muestra cómo entrar a una

#### Scenario: Pelear dentro de una mazmorra sin enemigo activo

- **WHEN** el jugador escribe `pelear` dentro de una mazmorra
- **THEN** la terminal distingue si hay un enemigo adyacente o no
- **AND** si lo hay, lo engancha o indica el paso exacto para atacarlo
- **AND** si no lo hay, indica caminar hacia un monstruo o jefe
- **AND** nunca responde “Usá explore” dentro de una mazmorra
