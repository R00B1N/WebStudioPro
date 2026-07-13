import type * as JSSynthNamespace from "js-synthesizer"

declare global {
  interface Window {
    JSSynth: typeof JSSynthNamespace
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve()
      return
    }
    const script = document.createElement("script")
    script.src = src
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`No se pudo cargar ${src}`))
    document.head.appendChild(script)
  })
}

let mainThreadPromise: Promise<typeof JSSynthNamespace> | null = null

// Loads the JSSynth namespace on the main thread. This alone is enough to use
// AudioWorkletNodeSynthesizer (it only talks to the worklet via message port),
// so libfluidsynth itself is not loaded here.
export function loadJSSynthMainThread(): Promise<typeof JSSynthNamespace> {
  if (!mainThreadPromise) {
    mainThreadPromise = loadScript(
      `${import.meta.env.BASE_URL}vendor/js-synthesizer/js-synthesizer.min.js`
    ).then(() => window.JSSynth)
  }
  return mainThreadPromise
}

const workletReadyByContext = new WeakMap<AudioContext, Promise<void>>()

// Loads libfluidsynth + the js-synthesizer worklet processor into the given
// context's AudioWorklet global scope. Safe to call more than once per context.
export function ensureAudioWorkletReady(context: AudioContext): Promise<void> {
  let promise = workletReadyByContext.get(context)
  if (!promise) {
    const base = import.meta.env.BASE_URL
    promise = context.audioWorklet
      .addModule(`${base}vendor/js-synthesizer/libfluidsynth-2.4.6.js`)
      .then(() => context.audioWorklet.addModule(`${base}vendor/js-synthesizer/js-synthesizer.worklet.min.js`))
      .then(() => context.audioWorklet.addModule(`${base}worklets/synth-extensions.js`))
    workletReadyByContext.set(context, promise)
  }
  return promise
}
