import * as Tone from "tone"

export type TrackKind = "audio" | "instrument"

export abstract class Track {
  readonly id: string
  readonly kind: TrackKind
  name: string

  protected readonly context: AudioContext
  readonly input: GainNode
  private readonly panner: StereoPannerNode
  private readonly faderGain: GainNode
  private readonly muteGain: GainNode
  private readonly analyser: AnalyserNode
  private readonly levelBuffer: Uint8Array<ArrayBuffer>

  // Insert FX chain (native input -> EQ -> Compressor -> Delay -> native panner).
  // Neutral by default: flat EQ, ratio-1 ("off") compressor, zero delay wet.
  // fxBridge exists purely because a plain native AudioNode can't `.connect()`
  // directly into a composite Tone effect like EQ3 (its `.input` is itself a
  // Tone object, not a raw AudioNode) — Tone.Gain's input/output *are* plain
  // native GainNodes, so it's the one node simple enough to bridge both ways.
  private readonly fxBridge: Tone.Gain
  private readonly eq: Tone.EQ3
  private readonly compressor: Tone.Compressor
  private readonly delay: Tone.FeedbackDelay

  private _gain = 1
  private _pan = 0
  private _muted = false
  private _soloed = false
  private _eqLow = 0
  private _eqMid = 0
  private _eqHigh = 0
  private _compThreshold = 0
  private _compRatio = 1
  private _delayTime = 0.25
  private _delayFeedback = 0.3
  private _delayWet = 0

  constructor(context: AudioContext, kind: TrackKind, name: string, id?: string) {
    this.id = id ?? crypto.randomUUID()
    this.context = context
    this.kind = kind
    this.name = name

    this.input = context.createGain()
    this.panner = context.createStereoPanner()
    this.faderGain = context.createGain()
    this.muteGain = context.createGain()
    this.analyser = context.createAnalyser()
    this.analyser.fftSize = 256
    this.levelBuffer = new Uint8Array(new ArrayBuffer(this.analyser.fftSize))

    this.fxBridge = new Tone.Gain()
    this.eq = new Tone.EQ3()
    this.compressor = new Tone.Compressor({ threshold: 0, ratio: 1 })
    this.delay = new Tone.FeedbackDelay({ delayTime: 0.25, feedback: 0.3, wet: 0 })

    this.input.connect(this.fxBridge.input)
    this.fxBridge.connect(this.eq)
    this.eq.connect(this.compressor)
    this.compressor.connect(this.delay)
    this.delay.connect(this.panner)
    this.panner.connect(this.faderGain)
    this.faderGain.connect(this.muteGain)
    this.muteGain.connect(this.analyser)
  }

  // Instant peak level in [0, 1], sampled post-fader/mute. Cheap enough to poll every frame.
  getLevel(): number {
    this.analyser.getByteTimeDomainData(this.levelBuffer)
    let peak = 0
    for (let i = 0; i < this.levelBuffer.length; i++) {
      const v = Math.abs(this.levelBuffer[i] - 128) / 128
      if (v > peak) peak = v
    }
    return peak
  }

  connectOutputTo(destination: AudioNode) {
    this.muteGain.connect(destination)
  }

  disconnectOutput() {
    this.muteGain.disconnect()
  }

  get gain() {
    return this._gain
  }

  set gain(value: number) {
    this._gain = value
    this.faderGain.gain.value = value
  }

  get pan() {
    return this._pan
  }

  set pan(value: number) {
    this._pan = value
    this.panner.pan.value = value
  }

  get muted() {
    return this._muted
  }

  set muted(value: boolean) {
    this._muted = value
  }

  get soloed() {
    return this._soloed
  }

  set soloed(value: boolean) {
    this._soloed = value
  }

  updateAudibility(anySoloed: boolean) {
    const audible = anySoloed ? this._soloed : !this._muted
    this.muteGain.gain.value = audible ? 1 : 0
  }

  get eqLow() {
    return this._eqLow
  }

  set eqLow(value: number) {
    this._eqLow = value
    this.eq.low.value = value
  }

  get eqMid() {
    return this._eqMid
  }

  set eqMid(value: number) {
    this._eqMid = value
    this.eq.mid.value = value
  }

  get eqHigh() {
    return this._eqHigh
  }

  set eqHigh(value: number) {
    this._eqHigh = value
    this.eq.high.value = value
  }

  get compThreshold() {
    return this._compThreshold
  }

  set compThreshold(value: number) {
    this._compThreshold = value
    this.compressor.threshold.value = value
  }

  get compRatio() {
    return this._compRatio
  }

  set compRatio(value: number) {
    this._compRatio = value
    this.compressor.ratio.value = value
  }

  get delayTime() {
    return this._delayTime
  }

  set delayTime(value: number) {
    this._delayTime = value
    this.delay.delayTime.value = value
  }

  get delayFeedback() {
    return this._delayFeedback
  }

  set delayFeedback(value: number) {
    this._delayFeedback = value
    this.delay.feedback.value = value
  }

  get delayWet() {
    return this._delayWet
  }

  set delayWet(value: number) {
    this._delayWet = value
    this.delay.wet.value = value
  }

  abstract getTypeName(): string
}
