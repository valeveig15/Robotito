# P12 — Modo Clase: grabación, silencio y recuperación

Revisión: 26/11/2026, [PR #176](https://github.com/valeveig15/Robotito/pull/176). **Recorrido de software y grabación de dos horas con audio generado comprobados; hardware físico pendiente.** Ver [P01-P12-AUDIT.md](P01-P12-AUDIT.md).

Actualización 29/11: se ejecutaron rechazo nativo de cuota en Chromium y caída real del proceso renderizador, con recuperación parcial, comprobación de bytes/SHA-256 y reproducción sin red. El ensayo breve de captura añade descarga y decodificación completa con FFmpeg. La [prueba de dos horas](https://github.com/valeveig15/Robotito/actions/runs/46297513559) pasó: 7.200,187 segundos de pared, 87.201.767 bytes y 7.200,181 segundos de audio decodificado; SHA-256 idéntico tras recarga/descarga. Resultado recuperado el 03/12/2026. [Informe y alcance](P01-P12-EXTERNAL-VALIDATION.md#almacenamiento-caída-del-navegador-y-duración).

## Funcionalidad y correcciones

- Se conservan transcripción y organización materia → tema → sesión, fechas, reproducción y descarga. Modo Clase suspende respuestas, reacciones, reglas y reproducción conversacional; una transcripción no ejecuta órdenes.
- `class-audio-journal.js` guarda manifiesto de sesión y fragmentos en la misma base IndexedDB que memoria y respaldos. Comprueba propietario, sesión, secuencia y tamaños. Los fragmentos internos no se mezclan con el listado de recuerdos.
- Fragmento y avance de manifiesto se escriben atómicamente. El cierre espera el último evento del grabador y las escrituras pendientes, sin presuponer que 80 ms basten. Archivo final y eliminación de fragmentos forman una sola transacción: si falla, quedan los fragmentos confirmados para recuperación.
- El panel ofrece **Recuperar audio parcial**, **Descartar fragmentos** y actualización si otra pestaña sigue grabando. Una reserva renovable impide reclamar una grabación activa; propietario, token y versión evitan mezclar escritores o historiales.
- Corte de pista, error del grabador, cuota insuficiente o exceso de cola detienen la grabación y liberan inmediatamente sus pistas clonadas. Finalizar solo el grabador no cierra el micrófono compartido. Eventos tardíos no reintroducen fragmentos.
- Corrección del 24/11: la solicitud opcional de almacenamiento persistente no bloquea el comienzo de la grabación ni la cancelación mientras Firefox espera una respuesta al permiso. La protección frente a desalojo sigue dependiendo de la concesión del navegador; no se afirma que esté concedida.
- Los errores no se presentan como audio completo. Un archivo parcial conserva únicamente bytes confirmados y su fecha final corresponde al último fragmento guardado. Si falla la finalización, se informa que deben revisarse las grabaciones interrumpidas.
- Cambiar de historial retira reproductores/URLs inmediatamente. Borrado, restauración y respaldo incluyen manifiestos y fragmentos persistentes; recuperar no resucita un historial eliminado. Restauración bloqueada mientras grabador o recuperación estén ocupados.
- Grabaciones antiguas completas conservan bytes. Fragmentos antiguos sin manifiesto se preservan sin atribuir, con fecha original desconocida y estado parcial; nunca se asignan a la persona actual. Si exceden el límite, se conservan en origen para revisión posterior.

## Evidencia automatizada

`npm run test:p12:browser` ejecuta dos suites, incluidas en `test:ci` y `test:browser:extended`:

| Suite | Evidencia |
| --- | --- |
| `tests/p12-class-recovery-browser.js` | 20 comprobaciones: secuencia, propietario, recarga, reserva entre pestañas, fallo transaccional, respaldo, anonimato, eliminación y migración. |
| `tests/p12-class-capture-browser.js` | Dos controles de red/lectura local, cuatro comprobaciones de captura nativa, escritura sin conexión y recarga/reproducción, más siete de fallos provocados de cuota/grabador y liberación de pistas: 13 en total. Si falta MediaRecorder en WebKit/Linux, verifica cuatro condiciones de rechazo seguro en lugar de afirmar captura nativa. |
| P04, P07, P10/P11 y P05 | Cancelación, privacidad de audios, backup/migración, silencio de clase, reproducción y seis idiomas. |

La señal proviene de AudioContext, sin micrófono físico ni voz humana. Los fallos de cuota son provocados; no equivalen a un corte eléctrico. Un motor de navegador no certifica el sistema operativo móvil correspondiente.

La emulación `context.setOffline(true)` de este WebKit impide leer incluso un Blob local de cinco bytes: fallan `arrayBuffer`, `Response` y `FileReader`, con o sin interceptación de solicitudes. Se reprodujo el fallo fuera del grabador. Para probar captura sin red, WebKit bloquea HTTP(S) con `internetdisconnected`; dos controles exigen que falle una petición y que siga funcionando la lectura local. Chromium/Firefox conservan la emulación nativa. El JSON identifica el método usado, reloj de audio, códec y fragmentos recibidos. Esto simula pérdida de red HTTP; no certifica modo avión físico ni caída de otros protocolos.

El WebKit 26.0 para Linux usado por Playwright 1.56.1 no expone MediaRecorder: se comprobó tanto en localhost seguro como en los artefactos de CI. En ese entorno se exige respuesta `unsupported`, ausencia de archivos/fragmentos, grabador inactivo y conservación de la pista compartida. El informe JSON distingue `nativeCapture: unavailable` de las pruebas efectivamente aprobadas. Chromium, Firefox y el job separado `webkit-native-class` en macOS exigen la API nativa; si falta, fallan. Los fallos de almacenamiento se prueban con un grabador simulado y se identifican por separado. Esta matriz no certifica Safari/iPhone físicos.

La migración de fragmentos antiguos con Blob se prueba en un perfil normal descartable, separado de cualquier perfil personal. Las grabaciones nuevas guardan ArrayBuffer en IndexedDB. El recorrido real de captura incluye una interacción de usuario antes de iniciar audio y volver a reproducirlo.

## Límites explícitos

- Máximo de 128 MiB por grabación y 8 MiB de fragmentos pendientes de escritura. Alcanzar un límite detiene y conserva la parte confirmada. No se promete grabación ilimitada ni horas independientes de códec, cuota, RAM y dispositivo.
- Solo se recuperan fragmentos confirmados; cerrar el proceso puede perder el fragmento sin escribir. Cerrar la página no mantiene captura. La duración con señal generada se ensaya en CI; bloqueo de pantalla, pérdida de energía y duración con micrófonos físicos siguen requiriendo esos dispositivos.
- Persistencia según P07: perfil confirmado o historial de visitante consentido; sesiones anónimas en RAM, descartadas al recargar. No se guarda en secreto una conversación anónima.
- Audio local sin red mientras la aplicación está cargada. La transcripción depende del motor ASR: si necesita red puede detenerse aunque continúe el archivo local. No se inventa texto faltante.
- Ensamblar requiere RAM y espacio adicional. El navegador puede desalojar almacenamiento; solicitar persistencia no garantiza su concesión. Una copia descargada protege ante pérdida del dispositivo.
