class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.recording = false
    this.chunks = []
    this.port.onmessage = (event) => {
      if (event.data === "start") {
        this.recording = true
        this.chunks = []
      } else if (event.data === "stop") {
        this.recording = false
        this.port.postMessage({ type: "data", chunks: this.chunks })
      }
    }
  }

  process(inputs) {
    const input = inputs[0]
    if (this.recording && input.length > 0) {
      this.chunks.push(input[0].slice())
    }
    return true
  }
}

registerProcessor("recorder-processor", RecorderProcessor)
