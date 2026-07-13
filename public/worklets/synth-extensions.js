// Small extensions called via AudioWorkletNodeSynthesizer.callFunction(), which
// hands us the real (worklet-side) FluidSynth `Synthesizer` instance — this is
// how we reach reverb and per-channel envelope generators, which the
// AudioWorkletNodeSynthesizer wrapper itself does not expose directly.

globalThis.wsproSetReverb = function (synth, param) {
  synth.setReverbOn(param.level > 0)
  synth.setReverb(param.roomSize, param.damping, param.width, param.level)
}

globalThis.wsproSetEnvelope = function (synth, param) {
  // GEN_ATTACK_VOL_ENV = 34, GEN_RELEASE_VOL_ENV = 38 (both in timecents)
  synth.setGenerator(param.channel, 34, param.attackTimecents)
  synth.setGenerator(param.channel, 38, param.releaseTimecents)
}
