import type * as JSSynthNamespace from "js-synthesizer"
import { Track } from "./Track"
import { loadJSSynthMainThread, ensureAudioWorkletReady } from "./loadJsSynthesizer"
import { saveBlob } from "./blobStore"

export interface InstrumentPreset {
  name: string
  bank: number
  num: number
}

function secondsToTimecents(seconds: number): number {
  return Math.round(1200 * Math.log2(Math.max(0.001, seconds)))
}

export class InstrumentTrack extends Track {
  midiEnabled = true
  soundFontName: string | null = null
  presets: InstrumentPreset[] = []
  currentPresetIndex: number | null = null

  reverbLevel = 0
  attackSeconds = 0.001
  releaseSeconds = 0.05

  // Which incoming MIDI channel (0-15) this track responds to, or null for
  // "omni" (any channel). Regardless of the incoming channel, notes are
  // always rendered on the synth's own channel 0 internally — this track's
  // SoundFont/preset/reverb/envelope are only ever assigned to channel 0
  // (see loadSoundFontFromArrayBuffer/selectPreset/setReverbLevel below), so
  // a keyboard transmitting on a non-zero channel (common on some Android
  // MIDI setups) would otherwise trigger notes on a channel with no preset
  // assigned and stay silent.
  midiChannel: number | null = null

  frozen = false
  private frozenNotes = new Set<number>()

  isReady = false
  private synth: JSSynthNamespace.AudioWorkletNodeSynthesizer | null = null
  readonly ready: Promise<void>
  private sfontId: number | null = null

  constructor(context: AudioContext, name: string, id?: string) {
    super(context, "instrument", name, id)
    this.ready = this.init()
  }

  getTypeName() {
    return "Instrumento"
  }

  private async init() {
    const [JSSynth] = await Promise.all([loadJSSynthMainThread(), ensureAudioWorkletReady(this.context)])
    const synth = new JSSynth.AudioWorkletNodeSynthesizer()
    synth.init(this.context.sampleRate)
    const node = synth.createAudioNode(this.context)
    node.connect(this.input)
    this.synth = synth
    this.isReady = true
  }

  async loadSoundFont(file: File) {
    const buf = await file.arrayBuffer()
    await this.loadSoundFontFromArrayBuffer(buf, file.name)
    void saveBlob(this.id, buf)
  }

  // Used both by loadSoundFont() and by session restore, which already has
  // the raw bytes from IndexedDB and shouldn't re-save them right back.
  async loadSoundFontFromArrayBuffer(buf: ArrayBuffer, name: string) {
    if (!this.synth) await this.ready
    this.sfontId = await this.synth!.loadSFont(buf.slice(0))
    this.synth!.midiProgramSelect(0, this.sfontId, 0, 0)
    this.soundFontName = name
    await this.refreshPresets()
  }

  private async refreshPresets() {
    if (!this.synth || this.sfontId == null) return
    const sfont = await this.synth.getSFontObject(this.sfontId)
    const iterable = await sfont.getPresetIterable()
    const list: InstrumentPreset[] = []
    for (const p of iterable) list.push({ name: p.name, bank: p.bankNum, num: p.num })
    list.sort((a, b) => a.bank - b.bank || a.num - b.num)
    this.presets = list
    const currentIndex = list.findIndex((p) => p.bank === 0 && p.num === 0)
    this.currentPresetIndex = currentIndex >= 0 ? currentIndex : list.length > 0 ? 0 : null
  }

  selectPreset(index: number) {
    const preset = this.presets[index]
    if (!preset || !this.synth || this.sfontId == null) return
    this.synth.midiProgramSelect(0, this.sfontId, preset.bank, preset.num)
    this.currentPresetIndex = index
  }

  setMidiChannel(channel: number | null) {
    this.midiChannel = channel
  }

  handleRawMidi(status: number, channel: number, d1: number, d2: number) {
    if (!this.synth) return
    if (this.midiChannel != null && channel !== this.midiChannel) return
    switch (status) {
      case 0x90:
        if (d2 === 0) this.sendNoteOff(0, d1)
        else this.synth.midiNoteOn(0, d1, d2)
        break
      case 0x80:
        this.sendNoteOff(0, d1)
        break
      case 0xb0:
        this.synth.midiControl(0, d1, d2)
        break
      case 0xc0:
        if (this.sfontId != null) this.synth.midiProgramSelect(0, this.sfontId, 0, d1)
        break
      case 0xe0:
        this.synth.midiPitchBend(0, (d2 << 7) | d1)
        break
    }
  }

  noteOn(key: number, velocity: number) {
    this.synth?.midiNoteOn(0, key, velocity)
  }

  noteOff(key: number) {
    this.sendNoteOff(0, key)
  }

  private sendNoteOff(channel: number, key: number) {
    // While frozen, notes that were already sounding at freeze-time are held
    // forever (no note-off sent) until unfreeze() explicitly releases them.
    if (this.frozen && this.frozenNotes.has(key)) return
    this.synth?.midiNoteOff(channel, key)
  }

  // Worship-keys "pad freeze": whatever notes are sounding right now on this
  // track keep ringing indefinitely, even after the keys are released.
  freeze(heldNotes: ReadonlySet<number>) {
    this.frozen = true
    this.frozenNotes = new Set(heldNotes)
  }

  unfreeze() {
    for (const key of this.frozenNotes) this.synth?.midiNoteOff(0, key)
    this.frozenNotes.clear()
    this.frozen = false
  }

  setSustain(on: boolean) {
    this.synth?.midiControl(0, 64, on ? 127 : 0)
  }

  setReverbLevel(level: number) {
    this.reverbLevel = level
    void this.synth?.callFunction("wsproSetReverb", {
      roomSize: 0.7,
      damping: 0.2,
      width: 0.8,
      level,
    })
    // The reverb unit's own level controls the effect's character, but each
    // channel also needs its reverb-send amount (CC 91) raised, or none of
    // its signal actually reaches the reverb bus.
    this.synth?.midiControl(0, 91, Math.round(level * 127))
  }

  setEnvelope(attackSeconds: number, releaseSeconds: number) {
    this.attackSeconds = attackSeconds
    this.releaseSeconds = releaseSeconds
    void this.synth?.callFunction("wsproSetEnvelope", {
      channel: 0,
      attackTimecents: secondsToTimecents(attackSeconds),
      releaseTimecents: secondsToTimecents(releaseSeconds),
    })
  }
}
