# WebStudioPro

Estudio de audio y MIDI multipista que corre enteramente en el navegador. Sin instalación, sin backend: motor de audio en Web Audio API + Tone.js, sintetizador SoundFont (FluidSynth) vía WebAssembly, y entrada MIDI real a través de la Web MIDI API.

## Características

- **Pistas de audio**: grabación desde micrófono, carga de archivos, forma de onda real renderizada en vivo, exportación a WAV.
- **Pistas de instrumento**: motor FluidSynth (`js-synthesizer`, WASM) con carga de SoundFonts (`.sf2`/`.sf3`) propios, selector de presets con nombres reales del banco cargado, envolvente ADSR (attack/release) y nivel de reverb por pista.
- **Cadena de efectos por pista**: EQ de 3 bandas, compresor y delay con feedback, sobre `Tone.js`.
- **Bus maestro**: fader general con limitador (evita saturación al sumar todas las pistas) y medidor de nivel en vivo.
- **Modo pad / freeze**: sostiene un acorde de instrumento indefinidamente (útil para pads tipo "ambiente" de worship) sin necesidad de mantener las teclas presionadas.
- **Entrada MIDI real**: `navigator.requestMIDIAccess` — conecta un teclado MIDI físico y toca directo sobre cualquier pista de instrumento habilitada.
- **Piano virtual** en pantalla con clic y arrastre, más sustain.
- **Metrónomo** con scheduler propio de look-ahead (no depende de `Tone.Transport` para el timing).
- **Sesiones**: exportación/importación completa del proyecto (pistas, FX, SoundFonts y audio embebidos) a un único archivo `.json` portable.
- **Interfaz responsiva**: se adapta desde escritorio hasta pantallas de celular.
- **Tema claro/oscuro** con persistencia local.
- **Instalable como app (PWA)**: manifest + service worker, con ícono propio y modo standalone.

## Stack técnico

- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vite.dev/)
- [Tailwind CSS 4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/) (sobre [Base UI](https://base-ui.com/))
- [Tone.js](https://tonejs.github.io/) para el motor de audio y la cadena de efectos
- [js-synthesizer](https://github.com/jet2jet/js-synthesizer) (FluidSynth compilado a WebAssembly) para la síntesis SoundFont
- Web MIDI API para entrada de hardware MIDI
- IndexedDB para el almacenamiento de blobs binarios (audio y SoundFonts) de la sesión

## Requisitos

- Node.js 18+ y npm
- Un navegador basado en Chromium (Chrome, Edge, Brave, Chromium) — **Web MIDI API no está soportada en Firefox ni Safari**, así que la entrada MIDI física solo funciona en estos navegadores.
- Un archivo SoundFont (`.sf2`) propio para las pistas de instrumento (no se incluye ninguno en el repositorio).

## Uso

```bash
npm install
npm run dev
```

Abre `http://localhost:5173` en un navegador Chromium.

### Scripts disponibles

| Comando           | Descripción                                    |
| ----------------- | ----------------------------------------------- |
| `npm run dev`      | Servidor de desarrollo con hot reload           |
| `npm run build`    | Type-check (`tsc -b`) + build de producción     |
| `npm run preview`  | Sirve el build de producción localmente         |
| `npm run lint`     | Lint del código con Oxlint                      |

## Estructura del proyecto

```
src/
  audio/          Motor de audio: AudioEngine, Track base, AudioTrack, InstrumentTrack,
                   almacenamiento de blobs (IndexedDB), utilidades de WAV y forma de onda
  components/     Interfaz: barra de transporte, filas de pista, mezclador de FX,
                   piano virtual, medidores de nivel, toggle de tema
  components/ui/  Componentes base de shadcn/ui
  hooks/          Hooks de React sobre el motor de audio (useSyncExternalStore) y el tema
public/
  manifest.webmanifest, sw.js, íconos   Configuración de PWA
```

## Despliegue

Es una SPA estática (Vite): `npm run build` genera `dist/` listo para servir desde cualquier hosting estático (GitHub Pages, Vercel, Netlify, etc.).

Si se despliega como *project page* de GitHub Pages (`https://usuario.github.io/nombre-repo/`), hay que fijar la ruta base en `vite.config.ts`:

```ts
export default defineConfig({
  base: "/nombre-repo/",
  // ...
})
```

El manifest y el service worker (`public/manifest.webmanifest`, `public/sw.js`) ya están listos para que el navegador ofrezca "Instalar app" / "Agregar a pantalla de inicio" una vez desplegado bajo HTTPS.

## Notas

Este proyecto es un work in progress personal, construido de forma iterativa. No incluye SoundFonts propios por tamaño y licencia — cada usuario debe cargar los suyos desde la interfaz.
