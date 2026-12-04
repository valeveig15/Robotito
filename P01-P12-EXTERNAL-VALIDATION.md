# Robotito — pruebas adicionales de los puntos 1 al 12

Actualización: 04/12/2026. Ejecuciones iniciadas el 27/11 y 29/11; resultados recuperados y latencia completada el 03/12. Cambios y checks de esa campaña: [PR #179](https://github.com/valeveig15/Robotito/pull/179). Complementa la [revisión de los doce puntos](P01-P12-AUDIT.md).

Se ejecutaron evaluaciones con modelos reales y datos públicos, recuperación frente a fallos nativos del navegador y cambios horarios. Los resultados externos detectaron carencias de precisión que la regresión sintética no mostraba. **Los doce puntos siguen sin aceptación integral.** La grabación de dos horas reales pasó en CI, incluida su decodificación completa. Se conserva el alcance de audio generado y navegador de escritorio.

## Resultado por punto

| Punto | Evidencia añadida | Estado que permite afirmar |
| --- | --- | --- |
| 01 — Semántica | 1.806 frases de MASSIVE, seis idiomas, tres dominios; 301 solicitudes originales con traducciones relacionadas. | Evaluación completada. Intención esperada en 428/1.806 casos; generalización insuficiente en este alcance. |
| 02 — Pruebas | Corregida la espera de condiciones asíncronas de IndexedDB; regresión de promesas falsas, rechazadas y bloqueadas; CI y ensayos nativos adicionales. | Las esperas ahora comprueban el resultado real. La aprobación de integración depende del HEAD final del PR. |
| 03 — Sonidos | 600 WAV de ESC-50, 3.000 segundos decodificados, 6.000 ventanas YAMNet; cinco folds y 487 grupos de origen declarados. | Evaluación completada. Baja recuperación de eventos positivos; reacciones humanas permanecen sin aprobar. |
| 04 — Captación | Whisper Base real sobre 60 grabaciones FLEURS, diez por idioma, 733,4 segundos; repetición de las mismas grabaciones para medir tiempos. Corregida selección de backend cuando hay API GPU pero no adaptador. | Piloto ASR completado sin red; WER inicial 32,2 %. Mediana de procesamiento en la repetición: 3,94 s. No equivale a calidad de micrófonos ni identificación facial. |
| 05 — Idiomas | Seis idiomas en los dos corpus; sondeo de los 30 pares de traducción nativa y conservación del original al no disponer de traducción. | Cada consulta de disponibilidad agotó cinco segundos en este entorno. Traducción libre no validada. |
| 06 — Voces | Inventario real del navegador: cero voces; repetida la suite de selección, grabación, borrado y seis idiomas con las esperas corregidas. | Comportamiento de software probado; pronunciación, voces del sistema y reproducción física siguen sin medir. |
| 07 — Memoria | Rechazo nativo de cuota, recuperación tras recarga y cierre forzado del renderizador; repetidas las suites de memoria, backup, reversión, ámbitos y privacidad. | Conservación y recuperación verificadas bajo esas condiciones. No certifica agotamiento de disco físico, energía ni atribución biométrica. |
| 08 — Personas | Conservada la regresión de consentimiento, aislamiento y borrado. | Sin participantes ni corpus biométrico consentido disponible; falsas aceptaciones/rechazos siguen sin medir. |
| 09 — Visitantes | Ensayos de almacenamiento usan visitante creado mediante consentimiento en la interfaz. Repetida la suite de cifrado, recarga, vínculo revisado y eliminación. | Bóveda y recuperación de ese historial comprobadas; reencuentro físico e identificación de personas parecidas pendientes. |
| 10 — Tiempo | Fechas locales, relativas y explícitas en seis zonas; días de 23, 25, 23,5 y 24,5 horas. | Límites de calendario comprobados con reglas reales de zona horaria y fechas inyectadas. |
| 11 — Reglas | Horas repetidas/omitidas por DST, persistencia tras recarga, recordatorios relativos y órdenes en RAM. | Un aviso diario no se repite en la segunda aparición de la hora. Una hora inexistente se omite; la regla funciona al día siguiente. |
| 12 — Clase | Audio nativo recuperado después de cuota y caída del renderizador; prueba breve con descarga, SHA-256 y decodificación completa. | Ensayos breves y una grabación continua de 7.200 segundos reales aprobados en [Actions](https://github.com/valeveig15/Robotito/actions/runs/46297513559). |

## Comprensión: corpus externo MASSIVE

Datos de [Amazon Science, MASSIVE 1.0](https://github.com/alexa/massive), CC BY 4.0. Se seleccionaron todos los ejemplos de la partición original de prueba para `weather_query`, `datetime_query` y `qa_definition` en es-ES, en-US, pt-PT, fr-FR, it-IT y de-DE. El mapeo se fijó antes de ejecutar: clima → `weather`, fecha/hora → `date` o `time`, definición → `definition`.

| Idioma | Frases | Intención esperada | Intención esperada y ejecutable | Abstenciones |
| --- | ---: | ---: | ---: | ---: |
| Español | 301 | 79 | 77 | 122 |
| Inglés | 301 | 109 | 88 | 132 |
| Portugués | 301 | 50 | 46 | 155 |
| Francés | 301 | 49 | 23 | 260 |
| Italiano | 301 | 53 | 36 | 205 |
| Alemán | 301 | 88 | 67 | 177 |
| Total | 1.806 | 428 (23,7 %) | 337 (18,7 %) | 1.051 |

Hubo cero autorizaciones inesperadas de lectura de clases. Se evalúa `semantic-planner.plan`, sin modelo de lenguaje opcional, respuestas, datos meteorológicos ni ejecución de acciones. No es una medición de respuestas finales de toda la aplicación. Las traducciones de cada ID están relacionadas; no se presentan como 1.806 solicitudes independientes. Las etiquetas originales no se sustituyeron por las predicciones. El planificador no fue ajustado con estos resultados en este incremento. Su cobertura lingüística y la prioridad de definiciones frente a consultas concretas requieren trabajo adicional.

[Resumen, hash del planificador y procedencia](tests/reports/external-20261129/massive-summary.json).

## Sonidos: YAMNet real sobre ESC-50

[ESC-50, Karol J. Piczak](https://github.com/karolpiczak/ESC-50), revisión `33c8ce9eb2cf0b1c2f8bcf322eb349b6be34dbb6`, CC BY-NC 3.0: evaluación no comercial. Se conservaron las quince categorías preseleccionadas y sus cuarenta grabaciones, incluyendo golpes de puerta. El preparador usaba `door_knock`; se corrigió al nombre original `door_wood_knock`, evitando excluir cuarenta negativos.

Se usó YAMNet float32/1 a través de MediaPipe Tasks Audio 1.1.1 y la política temporal existente. No se cambiaron umbrales. Folds 1–3: desarrollo (360 clips); fold 4: validación (120); fold 5: prueba (120). La inspección decodificó todos los archivos y rechazó duplicados exactos; los grupos se verificaron contra los identificadores declarados por el corpus.

| Evento | Positivos detectados, todos los folds | Falsos positivos, todos los folds | Positivos detectados, fold 5 |
| --- | ---: | ---: | ---: |
| Aplauso | 8/40 | 0/560 | 2/8 |
| Risa | 1/40 | 1/560 | 1/8 |
| Llanto | 19/40 | 0/560 | 1/8 |
| Tos | 11/40 | 0/560 | 1/8 |
| Estornudo | 1/40 | 0/560 | 0/8 |

La precisión aparente alta de algunas clases procede de muy pocas detecciones y no compensa las omisiones. Las etiquetas son por clip de cinco segundos: no aportan instantes de eventos, sesiones continuas revisadas ni diversidad de micrófonos identificados. Los cocientes por hora de clips negativos del informe no son falsos avisos por hora de uso real. No hay garantía de independencia respecto al preentrenamiento de YAMNet. Se mantiene `automaticHumanReactionsApproved:false`.

[Resultados y particiones](tests/reports/external-20261129/esc50-summary.json) · [Auditoría de evidencia aún faltante](tests/reports/external-20261129/p03-readiness.json).

## Voz: Whisper real sobre FLEURS

[Google FLEURS](https://huggingface.co/datasets/google/fleurs), revisión `ec530e4925be650ff805e8863741d4ad80749e74`, CC BY 4.0. Se eligieron los primeros diez WAV del archivo original de prueba de cada idioma, sin seleccionar por acierto. Las referencias y hashes se conservan localmente. El informe versionado contiene métricas y hashes, sin redistribuir grabaciones.

La aplicación fallaba al seleccionar WebGPU por la mera existencia de `navigator.gpu`. Aquí esa API no devuelve un adaptador: el intento fallido impedía cargar también el modelo alternativo. La corrección consulta el adaptador con límite de 1,5 segundos y elige WASM ante ausencia, rechazo o demora. Se reprodujo el fallo antes del cambio y luego cargó Whisper Base cuantizado q8. Las 27 comprobaciones del ciclo de vida incluyen los tres resultados de la consulta y su vencimiento.

| Idioma | Clips | Errores de palabra / palabras de referencia | WER | Transcripciones vacías |
| --- | ---: | ---: | ---: | ---: |
| Español | 10 | 28/235 | 11,9 % | 0 |
| Inglés | 10 | 153/212 | 72,2 % | 6 |
| Portugués | 10 | 66/260 | 25,4 % | 0 |
| Francés | 10 | 140/306 | 45,8 % | 1 |
| Italiano | 10 | 41/235 | 17,4 % | 0 |
| Alemán | 10 | 53/245 | 21,6 % | 0 |
| Total | 60 | 481/1.493 | 32,2 % | 7 |

WER usa distancia de edición por palabras, normalización Unicode NFKC, minúsculas y separación de puntuación; conserva acentos y no equipara cifras con números escritos. El total se pondera por palabras. No hubo vencimientos de inferencia. El piloto se reanudó tras una interrupción, verificando prefijo ordenado de muestras, hashes, implementación y métricas; no se duplican filas.

Los audios entraron con su amplitud original en un MediaStream de Web Audio. Este recorrido no aplica la ganancia automática, supresión de ruido y cancelación de eco solicitadas a un micrófono por `getUserMedia`. En los siete archivos sin transcripción, el máximo RMS observado en ventanas de 85,3 ms estuvo por debajo de 0,009, mínimo actual del detector vocal. Esto identifica una limitación con entradas débiles de este recorrido; no mide cómo la compensaría un micrófono real. No se alteraron esos audios ni el umbral para mejorar la puntuación.

El tiempo `afterAudioMs` de la primera ejecución incluye una espera deliberada mínima de cuatro segundos y **no se presenta como latencia de inferencia**. La segunda ejecución terminó el 03/12 y registra los intervalos entre estados de procesamiento/escucha y la entrega de cada segmento. Repite exactamente los mismos 60 archivos; no amplía el número de grabaciones ni de participantes. Se reanudaron 40 filas verificadas del 29/11 y se procesaron las veinte restantes con el mismo hash de `speech-fallback.js` y versión de Chromium.

| Idioma | Intervalos de procesamiento completos | Mediana | p95 observado | Clips sin transcripción |
| --- | ---: | ---: | ---: | ---: |
| Español | 10 | 3,98 s | 4,76 s | 0/10 |
| Inglés | 4 | 3,64 s | 3,71 s | 6/10 |
| Portugués | 11 | 4,09 s | 4,49 s | 0/10 |
| Francés | 9 | 3,93 s | 5,16 s | 1/10 |
| Italiano | 10 | 4,16 s | 4,69 s | 0/10 |
| Alemán | 12 | 3,92 s | 4,66 s | 0/10 |
| Total | 56 | 3,94 s | 4,69 s | 7/60 |

El denominador de los tiempos son intervalos, no personas ni archivos: un archivo puede producir varios segmentos y un intervalo alemán no produjo texto. Hubo 55 entregas de texto, con mediana de 3,95 s después de finalizar el segmento; no se imputan tiempos de entrega a los siete archivos vacíos. El p95 usa rango más próximo, `ceil(0,95 × n)`; con estas pocas muestras, el p95 de cada idioma es su máximo observado. Se midió el recorrido WASM en CPU compartida, no tiempo aislado del procesador ni rendimiento de un dispositivo físico. `fromFileEndMs` se refiere a la entrega del evento `onended`, que la inferencia síncrona puede retrasar; no mide el fin acústico del habla.

La repetición tuvo 473 errores sobre 1.493 palabras (31,7 % WER), siete vacíos y cero vencimientos. Se conserva por separado el 32,2 % del primer recorrido: esta variación no demuestra una mejora del modelo y no se ajustaron sus parámetros ni el detector vocal.

Las URLs del modelo usan `resolve/main`; no se certifica una revisión inmutable del modelo ni ausencia de solapamiento con su entrenamiento. El tamaño piloto no permite generalizar estas tasas a personas, acentos, micrófonos o ruido no medidos.

[Resultados del primer recorrido](tests/reports/external-20261129/fleurs-summary.json) · [Repetición y tiempos observados](tests/reports/external-20261129/fleurs-timing-summary.json) · [Diagnóstico de amplitud](tests/reports/external-20261129/low-volume-diagnostic.json).

## Almacenamiento, caída del navegador y duración

Se probaron dos fallos nativos de Chromium con audio generado y un visitante que acepta persistencia en la interfaz:

- `test:p12:storage` impone una cuota de origen mediante CDP y espera un `QuotaExceededError` real de IndexedDB. No se reemplaza la operación de almacenamiento por una excepción ficticia. Robotito libera las pistas clonadas, conserva el micrófono compartido y deja los fragmentos confirmados cuando no puede finalizar. Restituida la cuota, recupera el archivo como parcial, lo reproduce sin red y comprueba bytes y SHA-256.
- El segundo ensayo provoca una caída real del proceso renderizador con `Page.crash`, mientras graba. No hay cierre ordenado mediante `pagehide`. Otra página del mismo contexto recupera el historial después de la reserva real de escritura; exige estado parcial, conservación del prefijo confirmado mediante SHA-256, reproducción sin red y eliminación de fragmentos pendientes.

Esto verifica el navegador bajo límites controlados; no representa corte eléctrico, disco físicamente lleno ni reinicio completo del sistema. Los perfiles y señales son de prueba.

La CI del 03/12 descubrió dos problemas del ejecutor. La restauración cifrada de WebKit leía el Blob en el documento que estaba recargándose: la traza mostró la navegación simultánea y `NotReadableError`. Ahora espera el documento nuevo y exige los mismos bytes; la reproducción local pasó en WebKit y Chromium sin cambiar el almacenamiento. El ensayo `Page.crash` también agotó el plazo en el runner Linux. Siguiendo el [diagnóstico de Playwright](https://github.com/microsoft/playwright/issues/44094), el proceso de ese ensayo filtra la memoria de sus volcados, si el control del kernel está disponible, antes de lanzar sus hijos. No cambia ajustes globales, no simula la caída ni omite la comprobación del evento y la integridad. La CI del HEAD final sigue siendo la puerta de integración.

La prueba de duración breve grabó 6,048 segundos de pared y decodificó 6,058 segundos del archivo completo. La ejecución local de dos horas del 27/11 terminó sin finalizar tras su último control a los 1.113 segundos: se registra como **interrumpida**, sin sumar ese tiempo a una nueva grabación. La [ejecución de CI](https://github.com/valeveig15/Robotito/actions/runs/46297513559) completó una sola grabación de **7.200,187 segundos de pared**, con **87.201.767 bytes**. Después de recargar, la reproducción sin red y la descarga conservaron el SHA-256; FFmpeg decodificó **7.200,181 segundos** del archivo completo. Finalizar llevó 14,82 segundos. No quedaron fragmentos pendientes. El heap JavaScript muestreado durante captura estuvo entre 4,99 y 9,95 MB; esta medida no representa toda la RAM del navegador ni el pico del ensamblado. El código de captura y la prueba prolongada no cambiaron después de esa ejecución.

[Cuota](tests/reports/external-20261129/p12-native-quota.json) · [Caída del renderizador](tests/reports/external-20261129/p12-renderer-crash.json) · [Resultado del ensayo prolongado](tests/reports/external-20261129/p12-endurance-status.json) · [Evidencia original de CI](tests/reports/external-20261129/p12-endurance-ci.json).

## Fechas y disponibilidad del entorno

Las pruebas de calendario usan las reglas de zona reales de Node/ICU en UTC, Montevideo, Katmandú, Nueva York, Berlín y Lord Howe. Inyectan instantes de observación: no simulan haber esperado días. Comprueban medianoche local, límites de días de distinta duración, hora omitida, hora repetida con recarga, segundo turno si el primero no se entregó y temporizadores relativos que cruzan el cambio de hora. Los temporizadores conversacionales permanecen en RAM. [Informe de zonas](tests/reports/external-20261129/p10-p11-timezones.json).

La verificación del sitio publicado el 04/12 encontró además un fallo en el recorrido completo: «¿Qué día es?» respondía con el modo día/noche. Se reprodujo antes de corregirlo; una expresión portuguesa coincidía dentro de la palabra española `que`. La regla exige ahora límites de palabra. [La nueva regresión de chat](tests/p10-calendar-dialogue-browser.js) usa el formulario visible y comprueba tres consultas de fecha, cuatro negativos de coincidencia parcial y tres consultas nocturnas explícitas. Se incorpora a la CI de Chromium, Firefox y WebKit. Este cambio del recorrido de respuesta no modifica ni vuelve a puntuar el planificador del piloto MASSIVE.

El sondeo real de este Chromium encontró cero dispositivos multimedia, `NotFoundError` para cámara y micrófono, cero voces, ningún adaptador GPU y ausencia de `LanguageModel`. Los treinta pares de `Translator.availability` agotaron su plazo individual. La aplicación conserva y etiqueta el texto original si no puede traducir. Un sondeo que registra ausencia correctamente no constituye aceptación de calidad física o lingüística. [Capacidades observadas](tests/reports/external-20261129/runtime-capabilities.json).

## Reproducir

Requisitos: Node y dependencias de `package-lock.json`, Python 3, Chromium de Playwright, FFmpeg y red para descargar los corpus/modelos. Los datos públicos quedan en `test-results/`, ignorado por Git. No se descargan mediante la aplicación ni se incorporan grabaciones al repositorio.

```bash
python3 scripts/download-validation-corpora.py massive
npm run evaluate:semantics:public
python3 scripts/download-validation-corpora.py esc50
npm run prepare:audio:esc50 -- test-results/public-corpora/esc50 all
npm run evaluate:audio -- test-results/public-corpora/esc50/robotito-esc50-all-manifest.json
npm run audit:audio:p03 -- test-results/public-corpora/esc50/robotito-esc50-all-manifest.json
python3 scripts/download-validation-corpora.py fleurs
npm run evaluate:asr:public
npm run test:runtime:capabilities
npm run test:p10-p11
npm run test:p12:storage
ROBOTITO_SOAK_SECONDS=7200 npm run test:p12:soak
```

Para guardar otra ejecución ASR: `npm run evaluate:asr:public -- test-results/public-corpora/fleurs --report=otra-ejecucion.json`. `--resume` exige el mismo protocolo, implementación, corpus y prefijo verificado. El workflow `class-endurance.yml` permite ejecutar el ensayo prolongado desde Actions o añadiendo al PR la etiqueta `validate-two-hour-recording`; cambios de documentación no reinician dos horas. CI ordinaria conserva la variante breve y los ensayos de almacenamiento.

Los informes distinguen ejecuciones completadas, precisión insuficiente, ausencias y la ejecución local interrumpida. Se conservan los avatares aprobados, «Chocar los cinco», el consentimiento, los ámbitos de memoria y la ausencia del control público de detener cámara/micrófono.
