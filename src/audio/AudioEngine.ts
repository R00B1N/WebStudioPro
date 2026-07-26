import * as Tone from "tone"
import { Track } from "./Track"
import { AudioTrack } from "./AudioTrack"
import { InstrumentTrack } from "./InstrumentTrack"
import { encodeWav } from "./wav"
import { loadBlob, saveBlob, deleteBlob, clearAllBlobs } from "./blobStore"

const SESSION_KEY = "webstudiopro:session"

function arrayBufferToBase64(buf: ArrayBuffer): string {
  let binary = ""
  const bytes = new Uint8Array(buf)
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

interface SessionTrackData {
  id: string
  kind: "audio" | "instrument"
  name: string
  gain: number
  pan: number
  muted: boolean
  soloed: boolean
  eqLow: number
  eqMid: number
  eqHigh: number
  compThreshold: number
  compRatio: number
  delayTime: number
  delayFeedback: number
  delayWet: number
  armed?: boolean
  hasAudio?: boolean
  midiEnabled?: boolean
  midiChannel?: number | null
  reverbLevel?: number
  attackSeconds?: number
  releaseSeconds?: number
  currentPresetIndex?: number | null
  soundFontName?: string | null
  hasSoundFont?: boolean
}

interface SessionData {
  version: 1
  bpm: number
  masterGain?: number
  tracks: SessionTrackData[]
}

export class AudioEngine {
  readonly context: AudioContext
  private readonly master: GainNode

  // Master bus tail: native master gain -> (bridge into Tone) -> a fast
  // brick-wall limiter, so summing several hot tracks/FX can't clip the
  // final output -> native meter -> destination.
  private readonly masterBridge: Tone.Gain
  private readonly limiter: Tone.Limiter
  private readonly masterAnalyser: AnalyserNode
  private readonly masterLevelBuffer: Uint8Array<ArrayBuffer>
  private _masterGain = 1

  private tracks: Track[] = []
  private listeners = new Set<() => void>()
  private noteListeners = new Set<(key: number, on: boolean) => void>()

  private playing = false
  private playheadAtStart = 0
  private contextTimeAtStart = 0
  private activeSources: AudioBufferSourceNode[] = []

  midiInputNames: string[] = []
  midiSupported = typeof navigator.requestMIDIAccess === "function"

  metronomeEnabled = false
  bpm = 120
  private metronomeTimerId: number | null = null
  private nextClickTime = 0

  setBpm(value: number) {
    this.bpm = value
    this.notify()
    this.saveSessionMeta()
  }

  get masterGain() {
    return this._masterGain
  }

  set masterGain(value: number) {
    this._masterGain = value
    this.master.gain.value = value
  }

  // Instant peak level in [0, 1] of the final mixed output, post-limiter.
  getMasterLevel(): number {
    this.masterAnalyser.getByteTimeDomainData(this.masterLevelBuffer)
    let peak = 0
    for (let i = 0; i < this.masterLevelBuffer.length; i++) {
      const v = Math.abs(this.masterLevelBuffer[i] - 128) / 128
      if (v > peak) peak = v
    }
    return peak
  }

  constructor() {
    this.context = new AudioContext()
    Tone.setContext(this.context)

    this.master = this.context.createGain()
    this.masterBridge = new Tone.Gain()
    this.limiter = new Tone.Limiter(-1)
    this.masterAnalyser = this.context.createAnalyser()
    this.masterAnalyser.fftSize = 256
    this.masterLevelBuffer = new Uint8Array(new ArrayBuffer(this.masterAnalyser.fftSize))

    this.master.connect(this.masterBridge.input)
    this.masterBridge.connect(this.limiter)
    this.limiter.connect(this.masterAnalyser)
    this.masterAnalyser.connect(this.context.destination)

    void this.setupMidi()
    // Safety-net autosave: catches settings tweaks (sliders, FX) that don't
    // otherwise route through notify(). Cheap — it's just small JSON.
    window.setInterval(() => this.saveSessionMeta(), 3000)
  }

  private playClick(time: number) {
    const osc = this.context.createOscillator()
    const gain = this.context.createGain()
    osc.frequency.value = 1000
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(0.3, time + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05)
    osc.connect(gain).connect(this.context.destination)
    osc.start(time)
    osc.stop(time + 0.06)
  }

  private notify = () => {
    // Reassign so useSyncExternalStore (which compares by reference) always
    // sees a change, even when only a track's internal state mutated in place.
    this.tracks = [...this.tracks]
    this.listeners.forEach((l) => l())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  subscribeNotes = (listener: (key: number, on: boolean) => void) => {
    this.noteListeners.add(listener)
    return () => this.noteListeners.delete(listener)
  }

  private notifyNote(key: number, on: boolean) {
    this.noteListeners.forEach((l) => l(key, on))
  }

  // Notes currently held down, from either the on-screen piano or real MIDI
  // input — used so a track can "freeze" (pad/worship-style) whatever chord
  // is sounding right now.
  private heldNotes = new Set<number>()

  // Routes a note from an on-screen/virtual keyboard the same way real MIDI
  // input is routed: to every instrument track with MIDI enabled.
  playNote(key: number, velocity = 100) {
    this.heldNotes.add(key)
    for (const track of this.tracks) {
      if (track instanceof InstrumentTrack && track.midiEnabled) track.noteOn(key, velocity)
    }
    this.notifyNote(key, true)
  }

  stopNote(key: number) {
    this.heldNotes.delete(key)
    for (const track of this.tracks) {
      if (track instanceof InstrumentTrack && track.midiEnabled) track.noteOff(key)
    }
    this.notifyNote(key, false)
  }

  // Locks whatever notes are currently held onto the given instrument track
  // so they keep sounding indefinitely, even after the keys are released —
  // the classic worship-keys "pad freeze" trick.
  freezeTrack(id: string) {
    const track = this.tracks.find((t) => t.id === id)
    if (track instanceof InstrumentTrack) track.freeze(this.heldNotes)
    this.notify()
  }

  unfreezeTrack(id: string) {
    const track = this.tracks.find((t) => t.id === id)
    if (track instanceof InstrumentTrack) track.unfreeze()
    this.notify()
  }

  setSustain(on: boolean) {
    for (const track of this.tracks) {
      if (track instanceof InstrumentTrack && track.midiEnabled) track.setSustain(on)
    }
  }

  getTracks = (): Track[] => this.tracks

  async addAudioTrack(name?: string, id?: string): Promise<AudioTrack> {
    const track = new AudioTrack(this.context, name ?? `Audio ${this.tracks.length + 1}`, id)
    track.connectOutputTo(this.master)
    this.tracks = [...this.tracks, track]
    this.updateAudibility()
    this.saveSessionMeta()
    return track
  }

  async addInstrumentTrack(name?: string, id?: string): Promise<InstrumentTrack> {
    const track = new InstrumentTrack(this.context, name ?? `Instrumento ${this.tracks.length + 1}`, id)
    await track.ready
    track.connectOutputTo(this.master)
    this.tracks = [...this.tracks, track]
    this.updateAudibility()
    this.saveSessionMeta()
    return track
  }

  removeTrack(id: string) {
    const track = this.tracks.find((t) => t.id === id)
    if (!track) return
    track.disconnectOutput()
    this.tracks = this.tracks.filter((t) => t.id !== id)
    this.updateAudibility()
    this.saveSessionMeta()
    void deleteBlob(id)
  }

  private applyFx(data: SessionTrackData, target: Track) {
    target.eqLow = data.eqLow ?? 0
    target.eqMid = data.eqMid ?? 0
    target.eqHigh = data.eqHigh ?? 0
    target.compThreshold = data.compThreshold ?? 0
    target.compRatio = data.compRatio ?? 1
    target.delayTime = data.delayTime ?? 0.25
    target.delayFeedback = data.delayFeedback ?? 0.3
    target.delayWet = data.delayWet ?? 0
  }

  private copyFx(source: Track, target: Track) {
    target.eqLow = source.eqLow
    target.eqMid = source.eqMid
    target.eqHigh = source.eqHigh
    target.compThreshold = source.compThreshold
    target.compRatio = source.compRatio
    target.delayTime = source.delayTime
    target.delayFeedback = source.delayFeedback
    target.delayWet = source.delayWet
  }

  async duplicateTrack(id: string) {
    const index = this.tracks.findIndex((t) => t.id === id)
    if (index < 0) return
    const source = this.tracks[index]
    const newId = crypto.randomUUID()
    let copy: Track

    if (source instanceof AudioTrack) {
      const audioCopy = new AudioTrack(this.context, `${source.name} (copia)`, newId)
      audioCopy.gain = source.gain
      audioCopy.pan = source.pan
      audioCopy.muted = source.muted
      audioCopy.soloed = source.soloed
      audioCopy.armed = source.armed
      this.copyFx(source, audioCopy)
      audioCopy.connectOutputTo(this.master)
      if (source.buffer) {
        const buf = await loadBlob(source.id)
        if (buf) {
          await audioCopy.loadFromArrayBuffer(buf)
          void saveBlob(newId, buf)
        }
      }
      copy = audioCopy
    } else if (source instanceof InstrumentTrack) {
      const instrumentCopy = new InstrumentTrack(this.context, `${source.name} (copia)`, newId)
      await instrumentCopy.ready
      instrumentCopy.gain = source.gain
      instrumentCopy.pan = source.pan
      instrumentCopy.muted = source.muted
      instrumentCopy.soloed = source.soloed
      instrumentCopy.midiEnabled = source.midiEnabled
      instrumentCopy.midiChannel = source.midiChannel
      this.copyFx(source, instrumentCopy)
      instrumentCopy.connectOutputTo(this.master)
      if (source.soundFontName) {
        const buf = await loadBlob(source.id)
        if (buf) {
          await instrumentCopy.loadSoundFontFromArrayBuffer(buf, source.soundFontName)
          void saveBlob(newId, buf)
          if (source.currentPresetIndex != null) instrumentCopy.selectPreset(source.currentPresetIndex)
        }
      }
      instrumentCopy.setReverbLevel(source.reverbLevel)
      instrumentCopy.setEnvelope(source.attackSeconds, source.releaseSeconds)
      copy = instrumentCopy
    } else {
      return
    }

    const next = [...this.tracks]
    next.splice(index + 1, 0, copy)
    this.tracks = next
    this.updateAudibility()
    this.saveSessionMeta()
  }

  renameTrack(id: string, name: string) {
    const track = this.tracks.find((t) => t.id === id)
    if (!track) return
    track.name = name
    this.notify()
    this.saveSessionMeta()
  }

  moveTrack(id: string, direction: "up" | "down") {
    const index = this.tracks.findIndex((t) => t.id === id)
    if (index < 0) return
    const target = direction === "up" ? index - 1 : index + 1
    if (target < 0 || target >= this.tracks.length) return
    const next = [...this.tracks]
    ;[next[index], next[target]] = [next[target], next[index]]
    this.tracks = next
    this.notify()
    this.saveSessionMeta()
  }

  updateAudibility = () => {
    const anySoloed = this.tracks.some((t) => t.soloed)
    this.tracks.forEach((t) => t.updateAudibility(anySoloed))
    this.notify()
    this.saveSessionMeta()
  }

  isPlaying() {
    return this.playing
  }

  getPlayheadSeconds(): number {
    if (!this.playing) return this.playheadAtStart
    return this.playheadAtStart + (this.context.currentTime - this.contextTimeAtStart)
  }

  async play() {
    if (this.playing) return
    await Tone.start()
    this.contextTimeAtStart = this.context.currentTime
    this.playing = true
    for (const track of this.tracks) {
      if (track instanceof AudioTrack) {
        const src = track.startPlaybackAt(this.context.currentTime, this.playheadAtStart)
        if (src) this.activeSources.push(src)
      }
    }
    if (this.metronomeEnabled) this.scheduleMetronome()
    this.notify()
  }

  stop() {
    if (!this.playing) return
    this.playheadAtStart = this.getPlayheadSeconds()
    this.playing = false
    this.unscheduleMetronome()
    this.activeSources.forEach((s) => {
      try {
        s.stop()
      } catch {
        // already stopped naturally
      }
    })
    this.activeSources = []
    this.notify()
  }

  rewind() {
    if (this.playing) this.stop()
    this.playheadAtStart = 0
    this.notify()
  }

  isRecording(): boolean {
    return this.tracks.some((t) => t instanceof AudioTrack && t.isRecording())
  }

  async startRecording() {
    const armed = this.tracks.filter((t): t is AudioTrack => t instanceof AudioTrack && t.armed)
    if (armed.length === 0) return
    await Promise.all(armed.map((t) => t.startRecording()))
    if (!this.playing) await this.play()
    this.notify()
  }

  async stopRecording() {
    const recording = this.tracks.filter((t): t is AudioTrack => t instanceof AudioTrack && t.isRecording())
    if (recording.length === 0) return
    await Promise.all(recording.map((t) => t.stopRecording()))
    this.stop()
    this.notify()
  }

  // Bounces every audible AudioTrack clip (respecting gain/pan/mute/solo) into
  // a single stereo WAV. Instrument tracks are not included: they only make
  // sound in response to live-played notes, so there is no timeline of events
  // to render offline.
  async renderMixdown(): Promise<Blob | null> {
    const audioTracks = this.tracks.filter((t): t is AudioTrack => t instanceof AudioTrack && !!t.buffer)
    if (audioTracks.length === 0) return null

    const maxDuration = Math.max(...audioTracks.map((t) => t.buffer!.duration))
    const anySoloed = this.tracks.some((t) => t.soloed)
    const offlineCtx = new OfflineAudioContext(
      2,
      Math.ceil(maxDuration * this.context.sampleRate),
      this.context.sampleRate
    )

    for (const track of audioTracks) {
      const audible = anySoloed ? track.soloed : !track.muted
      if (!audible) continue
      const source = offlineCtx.createBufferSource()
      source.buffer = track.buffer!
      const panner = offlineCtx.createStereoPanner()
      panner.pan.value = track.pan
      const gain = offlineCtx.createGain()
      gain.gain.value = track.gain
      source.connect(panner).connect(gain).connect(offlineCtx.destination)
      source.start(0)
    }

    const rendered = await offlineCtx.startRendering()
    return encodeWav(rendered)
  }

  setMetronomeEnabled(on: boolean) {
    this.metronomeEnabled = on
    if (on && this.playing) this.scheduleMetronome()
    else this.unscheduleMetronome()
    this.notify()
  }

  // Classic look-ahead scheduler (bypasses Tone.Transport, which turned out
  // to fire scheduleRepeat callbacks at twice the expected rate in this dev
  // setup): every 100ms, queue any click due to play in the next 200ms using
  // the audio context's own clock, which is the reliable way to time things
  // in the Web Audio API.
  private scheduleMetronome() {
    if (this.metronomeTimerId != null) return
    const lookaheadMs = 100
    const scheduleAheadSeconds = 0.2
    this.nextClickTime = this.context.currentTime
    const tick = () => {
      const beatSeconds = 60 / this.bpm
      while (this.nextClickTime < this.context.currentTime + scheduleAheadSeconds) {
        this.playClick(this.nextClickTime)
        this.nextClickTime += beatSeconds
      }
    }
    tick()
    this.metronomeTimerId = window.setInterval(tick, lookaheadMs)
  }

  private unscheduleMetronome() {
    if (this.metronomeTimerId != null) {
      clearInterval(this.metronomeTimerId)
      this.metronomeTimerId = null
    }
  }

  private buildSessionData(): SessionData {
    return {
      version: 1,
      bpm: this.bpm,
      masterGain: this._masterGain,
      tracks: this.tracks.map((t): SessionTrackData => {
        const base: SessionTrackData = {
          id: t.id,
          kind: t.kind,
          name: t.name,
          gain: t.gain,
          pan: t.pan,
          muted: t.muted,
          soloed: t.soloed,
          eqLow: t.eqLow,
          eqMid: t.eqMid,
          eqHigh: t.eqHigh,
          compThreshold: t.compThreshold,
          compRatio: t.compRatio,
          delayTime: t.delayTime,
          delayFeedback: t.delayFeedback,
          delayWet: t.delayWet,
        }
        if (t instanceof AudioTrack) {
          return { ...base, armed: t.armed, hasAudio: !!t.buffer }
        }
        if (t instanceof InstrumentTrack) {
          return {
            ...base,
            midiEnabled: t.midiEnabled,
            midiChannel: t.midiChannel,
            reverbLevel: t.reverbLevel,
            attackSeconds: t.attackSeconds,
            releaseSeconds: t.releaseSeconds,
            currentPresetIndex: t.currentPresetIndex,
            soundFontName: t.soundFontName,
            hasSoundFont: !!t.soundFontName,
          }
        }
        return base
      }),
    }
  }

  // Lightweight settings only (names, mixer values, FX, which tracks have a
  // file loaded) — cheap enough to write on every change. The actual SF2 /
  // audio binaries live in IndexedDB (see blobStore.ts) and are only written
  // once, when a file is loaded, since those can be large.
  saveSessionMeta = () => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(this.buildSessionData()))
    } catch {
      // storage full/unavailable — autosave is best-effort, not critical
    }
  }

  // Recreates tracks from a SessionData object (from localStorage or an
  // imported file) and — where a blob is cached in IndexedDB for that track
  // id — loads the actual SF2/audio too, so tracks come back ready to play.
  private async restoreTracks(data: SessionData): Promise<boolean> {
    for (const t of data.tracks) {
      if (t.kind === "audio") {
        const track = new AudioTrack(this.context, t.name, t.id)
        track.gain = t.gain
        track.pan = t.pan
        track.muted = t.muted
        track.soloed = t.soloed
        track.armed = t.armed ?? false
        this.applyFx(t, track)
        track.connectOutputTo(this.master)
        this.tracks = [...this.tracks, track]
        this.notify()
        if (t.hasAudio) {
          const buf = await loadBlob(t.id)
          if (buf) await track.loadFromArrayBuffer(buf)
        }
      } else {
        const track = new InstrumentTrack(this.context, t.name, t.id)
        await track.ready
        track.gain = t.gain
        track.pan = t.pan
        track.muted = t.muted
        track.soloed = t.soloed
        track.midiEnabled = t.midiEnabled ?? true
        track.midiChannel = t.midiChannel ?? null
        this.applyFx(t, track)
        track.connectOutputTo(this.master)
        this.tracks = [...this.tracks, track]
        this.notify()
        if (t.hasSoundFont) {
          const buf = await loadBlob(t.id)
          if (buf) {
            await track.loadSoundFontFromArrayBuffer(buf, t.soundFontName ?? "soundfont.sf2")
            if (t.currentPresetIndex != null) track.selectPreset(t.currentPresetIndex)
          }
        }
        if (t.reverbLevel) track.setReverbLevel(t.reverbLevel)
        if (t.attackSeconds != null && t.releaseSeconds != null) {
          track.setEnvelope(t.attackSeconds, t.releaseSeconds)
        }
      }
    }

    if (data.bpm) this.bpm = data.bpm
    if (data.masterGain != null) this.masterGain = data.masterGain
    this.updateAudibility()
    return data.tracks.length > 0
  }

  // Restores the last session from localStorage (see restoreTracks for what
  // actually gets rebuilt).
  async loadSession(): Promise<boolean> {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return false
    let data: SessionData
    try {
      data = JSON.parse(raw)
    } catch {
      return false
    }
    if (data.version !== 1 || !Array.isArray(data.tracks)) return false
    return this.restoreTracks(data)
  }

  // Clears everything: in-memory tracks, saved settings, and cached blobs —
  // a real "start fresh" rather than just an empty in-memory state.
  async newSession() {
    for (const track of this.tracks) track.disconnectOutput()
    this.tracks = []
    this.bpm = 120
    this.masterGain = 1
    localStorage.removeItem(SESSION_KEY)
    await clearAllBlobs()
    this.notify()
  }

  // Exports the whole project — settings plus the actual loaded SF2/audio
  // binaries (base64-embedded) — as a single portable .json file, so it can
  // be backed up outside the browser or handed to someone else.
  async exportSessionFile(): Promise<Blob> {
    const data = this.buildSessionData()
    const blobs: Record<string, string> = {}
    for (const t of data.tracks) {
      if (t.hasAudio || t.hasSoundFont) {
        const buf = await loadBlob(t.id)
        if (buf) blobs[t.id] = arrayBufferToBase64(buf)
      }
    }
    return new Blob([JSON.stringify({ ...data, blobs })], { type: "application/json" })
  }

  // Imports a project file exported with exportSessionFile(): replaces the
  // current session entirely.
  async importSessionFile(file: File) {
    const text = await file.text()
    const parsed = JSON.parse(text) as SessionData & { blobs?: Record<string, string> }
    if (parsed.version !== 1 || !Array.isArray(parsed.tracks)) {
      throw new Error("Archivo de sesión inválido")
    }

    await this.newSession()

    if (parsed.blobs) {
      for (const [id, base64] of Object.entries(parsed.blobs)) {
        await saveBlob(id, base64ToArrayBuffer(base64))
      }
    }

    await this.restoreTracks(parsed)
    this.saveSessionMeta()
  }

  private async setupMidi() {
    if (!this.midiSupported) return
    try {
      const access = await navigator.requestMIDIAccess()
      const names: string[] = []
      access.inputs.forEach((input) => {
        names.push(input.name ?? "MIDI")
        input.onmidimessage = (event) => {
          if (event.data) this.handleMidiMessage(event.data)
        }
      })
      this.midiInputNames = names
      this.notify()
    } catch {
      // permission denied or unsupported: MIDI stays unavailable
    }
  }

  private handleMidiMessage(data: Uint8Array) {
    const status = data[0] & 0xf0
    const channel = data[0] & 0x0f
    const d1 = data[1] ?? 0
    const d2 = data[2] ?? 0
    for (const track of this.tracks) {
      if (track instanceof InstrumentTrack && track.midiEnabled) {
        track.handleRawMidi(status, channel, d1, d2)
      }
    }
    if (status === 0x90 && d2 > 0) {
      this.heldNotes.add(d1)
      this.notifyNote(d1, true)
    } else if (status === 0x80 || (status === 0x90 && d2 === 0)) {
      this.heldNotes.delete(d1)
      this.notifyNote(d1, false)
    }
  }
}
