# Catálogo IHF · Test de reglas de juego

<p align="center">
  <img src="assets/promo/presentacion-horizontal.jpg" width="100%" alt="Banner de Catálogo IHF: «Prepara tu test de reglas de juego», con la pantalla de resultados de un test aprobado en escritorio y un test en curso en el móvil">
</p>

Aplicación web de estudio para preparar los catálogos oficiales de preguntas de
las Reglas de Juego de la IHF. Eliges los temas y la duración del test,
respondes, consultas en cada pregunta la directriz del reglamento en la que se
basa esa respuesta, ves si apruebas (80 % o más) y descargas un informe en PDF.

**En marcha: <https://catalogoihf.netlify.app/>**

Proyecto independiente: sin ningún tipo de vinculación con la IHF, la RFEBM ni
ninguna otra institución.

No hay nada que instalar: es un sitio estático que funciona entero en el
navegador y cada intento se queda en tu dispositivo.

## Qué es

Una herramienta de práctica para árbitros, formadores y opositores: convierte
los catálogos de preguntas de la IHF en tests interactivos con corrección
inmediata, acceso al reglamento y seguimiento del progreso. No hay cuentas, ni
servidores, ni envío de datos: el catálogo, el motor de corrección y las
estadísticas viajan con la web y viven en el navegador.

## Qué ofrece

- **432 preguntas** repartidas en **19 bloques temáticos**, desde el terreno de
  juego hasta las sanciones disciplinarias, pasando por el portero, el golpe
  franco, los 7 metros o la zona de cambios.
- **Práctica**: eliges los temas y la duración (5, 10, 20 o 30 preguntas) y
  cada intento se genera barajando el banco.
- **Test a medida**: abres una ventana para elegir cuántas preguntas (5, 10, 20
  o 30), cuánto tiempo (5, 15, 25 o 35 minutos) y de qué bloques salen, con los
  bloques desplegables, selección por bloque o pregunta suelta y un buscador
  para filtrar el catálogo. Las preguntas marcadas forman el banco y el test
  baraja las que necesite. Puedes elegir con o sin pistas y llevar cuenta atrás
  con entrega automática: al salir o recargar el reloj queda en pausa y el
  intento se puede reanudar durante 24 h; pasado ese plazo caduca.
- **Modo examen**: 30 preguntas de todo el reglamento en 35 minutos, sin pistas,
  con las reglas de corrección antes de empezar, avisos a los 5 minutos y al
  último minuto, entrega automática cuando el tiempo llega a cero y examen
  reanudable si cierras o recargas la pestaña mientras quede tiempo (el reloj
  nunca se detiene, así que un examen vencido ya no se puede recuperar).
- **Corrección por respuesta**: cada opción correcta suma un punto y cada opción
  errónea resta uno; la selección parcial de aciertos cuenta.
- **Pistas con el reglamento**: en cada pregunta puedes abrir las directrices
  que cita el catálogo, enlazadas a la página del PDF de las Reglas de Juego
  cuando la referencia corresponde a un capítulo conocido.
- **Nota y aprobado**: puntuación sobre el total de respuestas posibles, con el
  corte en el 80 % y dos decimales.
- **Repaso de fallos**: en práctica y en los tests a medida, al terminar puedes
  repetir solo las preguntas que no acertaste. Un examen no se repite por partes.
- **Estadísticas locales**: histórico por navegador con la mezcla de respuestas,
  la regla más y menos acertada, la evolución reciente y filtro por modalidad
  (práctica o examen).
- **Informe en PDF**: descarga un resumen con cabecera, totales y el detalle de
  aciertos y fallos, con estilos propios.
- **Todo en el dispositivo**: sin registro, sin cookies de terceros y con
  exportación del histórico en JSON antes de borrarlo.

## Cómo se usa

1. Elige la modalidad en el selector: **práctica** (temas y duración),
   **examen** (30 preguntas de todos los temas en 35 minutos, con las reglas de
   corrección antes de empezar) o **a medida** (preguntas, tiempo, pistas y
   bloques en una ventana con buscador).
2. Responde cada pregunta; en práctica y en los tests a medida con pistas, el
   botón de pista muestra las directrices que el catálogo cita para esa
   respuesta.
3. Al terminar verás la puntuación, si apruebas (>= 80 % de las respuestas
   posibles) y la revisión pregunta a pregunta.
4. Descarga el informe en PDF, repite los fallos o empieza un test nuevo.
5. Abre **Estadísticas** en la cabecera para consultar el histórico guardado en
   este dispositivo.

## Cómo se puntúa

- La nota se calcula sobre el **número de respuestas posibles** del test, no
  sobre el número de preguntas: un test de 5 preguntas cuyas preguntas suman 9
  respuestas correctas se puntúa sobre 9 (`5/6 → 83,33 %`).
- Cada pregunta suma un punto por cada opción correcta marcada y resta un punto
  por cada opción errónea marcada; la selección parcial de aciertos sigue
  contando y una pregunta puede terminar en negativo.
- Si el total queda en negativo, se muestra **0 %** y el resumen indica cuántas
  respuestas falladas hubo sobre las posibles; el historial guarda ese mismo
  0 %.
- Aprobado: `puntuación / respuestas posibles >= 0,80` (5/6, 8/9, 16/20),
  mostrado con dos decimales.

## Estadísticas en el dispositivo

Cada intento terminado se guarda en `localStorage` bajo `ihf.stats.v1`, por
navegador y por dispositivo: nada sale del navegador. De cada intento se
conservan la fecha, el porcentaje, la puntuación, el aprobado, la duración, el
tiempo empleado y una entrada por pregunta con su clasificación (acertada /
parcial / fallada / sin responder) y los puntos obtenidos.

- El botón **Estadísticas** aparece en la cabecera solo cuando este navegador
  tiene al menos un intento: es global para las tres pantallas y queda fuera de
  la zona de decisión de «Comenzar test». El diálogo compara la mitad reciente
  del histórico con la anterior, muestra la mezcla de respuestas, la regla más
  practicada (regla principal de `question.rules`) y la más floja en cuanto hay
  al menos 3 preguntas.
- Los intentos de «Repetir los fallos» se marcan como `retry`: cuentan para la
  práctica y para la precisión por regla, pero quedan fuera de la tendencia para
  que repetir fallos no haga parecer que empeoras.
- El histórico guarda los 200 intentos más recientes. Exporta el JSON antes de
  borrar; el diálogo también ofrece un borrado en dos pasos.
- Un almacenamiento corrupto, de otra versión o bloqueado (modo privado, cuota)
  degrada a un histórico vacío en lugar de romper la aplicación.

## Privacidad

El progreso, las estadísticas y las preferencias (por ejemplo, el tema) se
guardan en `localStorage` del navegador y no se envían a ningún servidor. El
sitio no carga scripts de analítica ni cookies de terceros en el cliente.

El alojamiento corre a cargo de Netlify, que procesa datos técnicos de la
conexión (IP, user agent y cabeceras) en sus logs de acceso para servir y
proteger el sitio. Netlify no instala cookies en sitios estáticos por defecto;
las excepciones son funciones opt-in como Split Testing, Identity o Netlify
Analytics (esta última es server-side y sin cookies). Si se activa alguna, debe
reflejarse en el aviso de privacidad.

## Stack

Todo viaja con el sitio; en tiempo de ejecución no se carga nada desde una CDN.

- **Tailwind CSS 3.4.16** (en compilación) — utilidades compiladas y purgadas
  por Vite + PostCSS desde `styles/main.css`; el tema vive en
  `tailwind.config.js`. Tailwind v4 no se adopta a propósito: cambia la
  semántica por defecto de bordes y anillos y sería una migración visual aparte.
- **Fuentes variables Inter y Google Sans Flex** — `.woff2` autohospedados en
  `public/fonts` y declarados a mano en `styles/fonts.css` con `format('woff2')`
  y una URL versionada. Dev, preview y build sirven el mismo archivo; el hint
  `woff2-variations` de Fontsource y las URLs reescritas por el dev server hacían
  caer la fuente al fallback. Cambiar `tailwind.config.js` exige reiniciar
  `pnpm dev`: Tailwind cachea la configuración dentro del proceso.
- **jsPDF** — se carga con un `import()` dinámico en la primera descarga de PDF,
  así que sus ~342 kB quedan fuera de la carga inicial.

## Estructura

```
index.html          shell de la aplicación, hero estático (imagen LCP) y contenedores de pantalla
tailwind.config.js  tema (colores, tipografías, movimiento)
vite.config.js      configuración de build (copia documents/ a dist/, precarga de fuentes, metadatos del catálogo)
styles/             entrada de build y capa de CSS propio (se carga después de las utilidades)
scripts/
  app.js            entrada del bundler: metadatos del catálogo + main.js
  scoring.js        regla del 80 % sobre las respuestas posibles y estado de cada pregunta
  quiz.js           generador de intentos (barajado, respuestas, informe)
  timer.js          reglas del modo examen y aritmética de la cuenta atrás (sin DOM)
  stats.js          histórico por navegador y agregaciones (sin DOM)
  data.js           acceso a metadatos y load() de las preguntas, más el análisis de pistas
  hint.js           componente compartido de pista desplegable
  dialog.js         shell de modales: trampa de foco, Escape, bloqueo de scroll
  pdf-modal.js      visor de PDF dentro de la app para enlaces al reglamento
  render.js         utilidades de DOM, cambio de pantalla, iconos y avisos
  screens/          pantallas de configuración / test / resultados / estadísticas (un chunk cada una)
  pdf.js            informe jsPDF (cabecera, resumen, secciones de aciertos y fallos)
  main.js           ciclo de vida: importa las pantallas bajo demanda y pide jsPDF al vuelo
data/questions.js   conjunto de datos generado (no editar a mano); se pide en el primer «Comenzar test»
data/rules.js       texto de las reglas extraído; alimenta las páginas /reglas/ y /aclaraciones/
tools/extract_catalog.py   regenera el conjunto de datos a partir de los PDF
seo/                generador de páginas estáticas (temas, reglas, aclaraciones) y sitemap
tests/              suite de node:test
```

## Páginas estáticas (SEO)

El test vive en una sola URL, así que el build publica además una página por
unidad de estudio, generada desde los mismos datos que usa la app:

- `/temas/` y `/temas/<id>-<slug>/` — un bloque temático por página, con sus preguntas, respuestas y referencias a las reglas.
- `/reglas/` y `/reglas/<n>/` — el texto de cada regla, párrafo a párrafo.
- `/aclaraciones/` — las aclaraciones oficiales.

`pnpm build` ejecuta `vite build` y después `node seo/build.mjs`, que
escribe las páginas y `sitemap.xml` en `dist/`. El contenido se copia literal de
`data/questions.js` y `data/rules.js`: el generador no reescribe ni resume el
texto de estudio. En desarrollo (`pnpm dev`) el servidor sirve esas mismas
páginas desde memoria, sin necesidad de compilar.

## Desarrollo

```
pnpm install
pnpm dev      # servidor de desarrollo
pnpm build    # build de producción en dist/
pnpm test     # suite de node:test
pnpm lint
```

## Tests

La suite cubre la integridad del conjunto de datos, la regla del 80 % sobre las
respuestas posibles, la corrección por respuesta, la clasificación compartida de
preguntas, el motor de test, la cuenta atrás del modo examen con sus avisos, el
almacén de estadísticas local y la resolución de las citas de las pistas al
texto de las reglas, además de las páginas estáticas y su sitemap.

## Aviso

Los catálogos de preguntas y las Reglas de Juego son de la IHF. Esta aplicación
es una herramienta personal de estudio y no tiene ningún tipo de vinculación con
la IHF, la RFEBM (Real Federación Española de Balonmano) ni ninguna otra
institución.
