# Dirección: Ridge & Pine Reception (Avery) — "On air"

## Concepto
Una recepcionista que nunca deja sonar el teléfono en vano. La interfaz es un **estudio al aire**: la voz de Avery es una onda viva, y cada llamada del día queda impresa como una barra en "la línea". Si tapo el logo, se lee "teléfono contestado, trabajo agendado".

## Estilo con nombre
Monocromo tech nocturno (grafito) + datos como diseño, con un solo color de señal. Distinto de Collections (verde bosque oscuro, menta) y de Vouch (lienzo claro, dorado).

- Fondo `#0B0C10`, superficies `#13141A` / `#1A1C24`, línea `rgba(255,255,255,.07)`.
- Señal Avery / en vivo: lima `#C8F560`.
- Puntaje: hot `#FF5D5D`, warm `#FFB443`, cold `#7FB6FF`; emergencia en rojo con pulso.
- Texto `#ECEDF2`, secundario `#A3A6B4`, tenue `#6B6F7F`.
- Fuentes: **Bricolage Grotesque** 500–600 (titulares y cifras) + **DM Sans** (UI). Sin mayúsculas monoespaciadas.
- Radio único 12px, etiquetas en píldora, botones de 42px con hover que sube y press a .97.

## Partitura
| Sección | Recurso | Por qué |
|---|---|---|
| Hero del panel | **Orbe de voz** (momento firma): anillo de 64 barras radiales que respiran como una voz, con "llamadas atendidas" contando en el centro; brillo lima detrás del dinero recuperado | Es la recepcionista: una voz siempre encendida |
| La línea | Tira de barras, una por llamada (alto = valor estimado, color = puntaje), entra creciendo desde la base; clic abre la llamada | El día de llamadas como un registro de audio |
| Llamadas | Filas con avatar, intención en píldora y puntaje; borde de color al hover | Escaneo rápido |
| Agenda | Días como columnas de horarios; abiertos en contorno, reservados en lima | La agenda es el resultado del trabajo de Avery |
| Devoluciones | Tarjetas con urgencia; la emergencia late en rojo | Lo urgente se ve primero |
| Talk to Avery | Orbe grande que cambia de estado: reposo (respira), escuchando (anillos rojos), Avery hablando (barras lima) | La página pública es la llamada misma |
| Base | Contadores, barras que se llenan, toasts, skeletons, drawer/bottom sheet, `prefers-reduced-motion` apaga ondas y pulsos | Se siente caro y liviano |

## Referencias
- **Linear** (Nivel Linear): solo el nivel de acabado.
- **Vapi / ElevenLabs** (productos de voz): orbe de voz como identidad, superficies oscuras sobrias.
- **Stripe**: pulido de números y gráficos que crecen.

## Reglas
Sin cambios de API ni de lógica: mismas rutas (`/api/dashboard`, `/api/calls/:id`, `/api/callbacks/:id/done`, `/api/demo/reset`, `/api/calls`, `/message`, `/audio`, `/end`, `/api/tts`). `talk.js` conserva todo su flujo; solo cambia el markup del hilo y estados visuales del orbe.
