# Reglas de balonmano · Tests de reglas de juego

<p align="center">
  <img src="assets/promo/presentacion-horizontal.jpg" width="100%" alt="Banner de Reglas de balonmano: «Prepara tu test de reglas de juego», con la pantalla de resultados de un test aprobado en escritorio y un test en curso en el móvil">
</p>

El sitio está en marcha en <https://reglasbalonmano.com/>.

Reglas de balonmano es un sitio de estudio para preparar los catálogos oficiales de
preguntas de las Reglas de Juego de la IHF. Eliges los temas y la duración del
test, respondes, consultas en cada pregunta la directriz del reglamento en la que
se basa esa respuesta, ves si apruebas con un 80 % o más y descargas un informe
en PDF.

No hay nada que instalar ni ninguna cuenta que crear: todo funciona en el
navegador y cada intento se queda en el dispositivo.

## Qué es

Una herramienta de práctica para árbitros, formadores y opositores. Convierte los
catálogos de preguntas de la IHF en tests interactivos con corrección inmediata,
acceso al reglamento y seguimiento del progreso. No hay cuentas ni servidores por
medio: el catálogo, el motor de corrección y las estadísticas viajan con la web y
viven en el navegador.

Además del test, el sitio publica una página por bloque temático, una página por
cada regla del reglamento con su texto párrafo a párrafo y un índice de
aclaraciones oficiales. Sirve para leer el catálogo y el reglamento sin pasar por
un test.

## Qué ofrece

El catálogo tiene 432 preguntas repartidas en 19 bloques temáticos, desde el
terreno de juego hasta las sanciones disciplinarias, pasando por el portero, el
golpe franco, los 7 metros o la zona de cambios. En la práctica eliges los temas y
la duración (5, 10, 20 o 30 preguntas) y cada intento se genera barajando el
banco.

El test a medida abre una ventana para elegir cuántas preguntas (5, 10, 20 o 30),
cuánto tiempo (5, 15, 25 o 35 minutos) y de qué bloques salen, con los bloques
desplegables, selección por bloque o por pregunta suelta y un buscador para
filtrar el catálogo. Las preguntas marcadas forman el banco y el test baraja las
que necesite. Puedes jugar con o sin pistas y llevar cuenta atrás con entrega
automática: al salir o recargar el reloj queda en pausa y el intento se puede
reanudar durante 24 horas; pasado ese plazo caduca.

El modo examen son 30 preguntas de todo el reglamento en 35 minutos, sin pistas,
con las reglas de corrección antes de empezar, avisos a los 5 minutos y al último
minuto y entrega automática cuando el tiempo llega a cero. Si cierras o recargas
la pestaña mientras quede tiempo, el examen se reanuda; el reloj nunca se detiene,
así que un examen vencido ya no se puede recuperar.

Cada respuesta se corrige por separado: cada opción correcta marcada suma un punto
y cada opción errónea resta uno, y la selección parcial de aciertos cuenta. En
cada pregunta puedes abrir las directrices que cita el catálogo, enlazadas a la
página del PDF de las Reglas de Juego cuando la referencia corresponde a un
capítulo conocido.

Al terminar ves la puntuación, si apruebas y la revisión pregunta a pregunta.
Desde ahí puedes repetir solo las preguntas que no acertaste, descargar un informe
en PDF con cabecera, totales y el detalle de aciertos y fallos, o empezar un test
nuevo. Un examen no se repite por partes. El histórico del navegador mezcla las
respuestas, señala la regla más y menos acertada, dibuja la evolución reciente y
se puede filtrar por modalidad.

Todo se queda en el dispositivo: sin registro, sin cookies de terceros y con
exportación del histórico en JSON antes de borrarlo.

## Cómo se usa

1. Elige la modalidad en el selector: práctica (temas y duración), examen (30
   preguntas de todos los temas en 35 minutos, con las reglas de corrección antes
   de empezar) o a medida (preguntas, tiempo, pistas y bloques en una ventana con
   buscador).
2. Responde cada pregunta. En práctica y en los tests a medida con pistas, el
   botón de pista muestra las directrices que el catálogo cita para esa respuesta.
3. Al terminar verás la puntuación, si apruebas (80 % o más de las respuestas
   posibles) y la revisión pregunta a pregunta.
4. Descarga el informe en PDF, repite los fallos o empieza un test nuevo.
5. Abre Estadísticas en la cabecera para consultar el histórico guardado en este
   dispositivo.

## Cómo se puntúa

La nota se calcula sobre el número de respuestas posibles del test, no sobre el
número de preguntas: un test de 5 preguntas cuyas preguntas suman 9 respuestas
correctas se puntúa sobre 9, así que 5 de 6 dan un 83,33 %.

Cada pregunta suma un punto por cada opción correcta marcada y resta un punto por
cada opción errónea marcada. La selección parcial de aciertos sigue contando y una
pregunta puede terminar en negativo. Si el total queda en negativo, se muestra un
0 % y el resumen indica cuántas respuestas falladas hubo sobre las posibles; el
histórico guarda ese mismo 0 %.

El aprobado está en una puntuación de 0,80 o más sobre las respuestas posibles
(5 de 6, 8 de 9, 16 de 20) y se muestra con dos decimales.

## Estadísticas en el dispositivo

Cada intento terminado se guarda en el almacenamiento local del navegador, por
navegador y por dispositivo: nada sale de él. De cada intento se conservan la
fecha, el porcentaje, la puntuación, el aprobado, la duración, el tiempo empleado
y una entrada por pregunta con su clasificación (acertada, parcial, fallada o sin
responder) y los puntos obtenidos.

El botón Estadísticas aparece en la cabecera solo cuando este navegador tiene al
menos un intento. El diálogo compara la mitad reciente del histórico con la
anterior, muestra la mezcla de respuestas, la regla más practicada y la más floja
en cuanto hay al menos 3 preguntas. Los intentos de repetir fallos cuentan para la
práctica y para la precisión por regla, pero quedan fuera de la tendencia para que
repetir fallos no haga parecer que empeoras.

El histórico guarda los 200 intentos más recientes. Exporta el JSON antes de
borrar; el diálogo también ofrece un borrado en dos pasos. Un almacenamiento
corrupto, de otra versión o bloqueado (modo privado, cuota) degrada a un histórico
vacío en lugar de romper el sitio.

## Privacidad

El progreso, las estadísticas y las preferencias (por ejemplo, el tema) se guardan
en el almacenamiento local del navegador y no se envían a ningún servidor. El
sitio no carga scripts de analítica ni cookies de terceros en el cliente.

El alojamiento corre a cargo de Netlify, que procesa datos técnicos de la conexión
(IP, user agent y cabeceras) en sus logs de acceso para servir y proteger el sitio
([política de privacidad de Netlify](https://www.netlify.com/privacy/)). Netlify
no instala cookies en sitios estáticos por defecto; las excepciones son funciones
opt-in como Split Testing, Identity o Netlify Analytics (esta última es server-side
y sin cookies). Si se activa alguna, debe reflejarse en el aviso de privacidad.

## Aviso

Los catálogos de preguntas y las Reglas de Juego son de la IHF. Este sitio es una
herramienta personal de estudio y no tiene ningún tipo de vinculación con la IHF,
la RFEBM (Real Federación Española de Balonmano) ni ninguna otra institución.

## Enlaces

- Sitio: <https://reglasbalonmano.com/>
- Código y avisos: <https://github.com/santimb96/ihf-rule-test>
- Autor: <https://smartinezdev.com>
- Invítame a un café: <https://ko-fi.com/smartinezdev>
