import { Track } from "./Track"
import { encodeWav } from "./wav"
import { saveBlob } from "./blobStore"

export class AudioTrack extends Track {
  buffer: AudioBuffer | null = null
  armed = false

  private recorderNode: AudioWorkletNode | null = null
  private micStream: MediaStream | null = null
  private micSource: MediaStreamAudioSourceNode | null = null
  private recording = false
  private workletReady = false

  constructor(context: AudioContext, name: string, id?: string) {
    super(context, "audio", name, id)
  }

  getTypeName() {
    return "Audio"
  }

  async loadFile(file: File) {
    const arrayBuf = await file.arrayBuffer()
    await this.loadFromArrayBuffer(arrayBuf)
    void saveBlob(this.id, arrayBuf)
  }

  // Used both by loadFile() and by session restore, which already has the
  // raw bytes from IndexedDB and shouldn't re-save them right back.
  async loadFromArrayBuffer(arrayBuf: ArrayBuffer) {
    this.buffer = await this.context.decodeAudioData(arrayBuf.slice(0))
  }

  startPlaybackAt(startTime: number, offsetSeconds: number): AudioBufferSourceNode | null {
    if (!this.buffer || offsetSeconds >= this.buffer.duration) return null
    const src = this.context.createBufferSource()
    src.buffer = this.buffer
    src.connect(this.input)
    src.start(startTime, offsetSeconds)
    return src
  }

  isRecording() {
    return this.recording
  }

  async startRecording() {
    if (this.recording) return
    if (!this.workletReady) {
      await this.context.audioWorklet.addModule(`${import.meta.env.BASE_URL}worklets/recorder-processor.js`)
      this.workletReady = true
    }
    this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.micSource = this.context.createMediaStreamSource(this.micStream)
    this.recorderNode = new AudioWorkletNode(this.context, "recorder-processor")
    this.micSource.connect(this.recorderNode)
    this.recorderNode.port.postMessage("start")
    this.recording = true
  }

  async stopRecording(): Promise<void> {
    if (!this.recording || !this.recorderNode) return
    const node = this.recorderNode

    const chunks = await new Promise<Float32Array[]>((resolve) => {
      node.port.onmessage = (event) => resolve(event.data.chunks as Float32Array[])
      node.port.postMessage("stop")
    })

    this.micStream?.getTracks().forEach((t) => t.stop())
    this.micSource?.disconnect()
    node.disconnect()
    this.recording = false
    this.recorderNode = null
    this.micSource = null
    this.micStream = null

    const totalLength = chunks.reduce((sum, c) => sum + c.length, 0)
    const merged = new Float32Array(totalLength)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.length
    }

    const newBuffer = this.context.createBuffer(1, merged.length, this.context.sampleRate)
    newBuffer.copyToChannel(merged, 0)
    this.buffer = newBuffer
  }

  getWavBlob(): Blob | null {
    if (!this.buffer) return null
    return encodeWav(this.buffer)
  }
}
