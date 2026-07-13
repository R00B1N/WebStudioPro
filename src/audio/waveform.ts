export function computeWaveformPeaks(buffer: AudioBuffer, numBuckets: number): Float32Array {
  const data = buffer.getChannelData(0)
  const bucketSize = Math.max(1, Math.floor(data.length / numBuckets))
  const peaks = new Float32Array(numBuckets)

  for (let i = 0; i < numBuckets; i++) {
    const start = i * bucketSize
    const end = Math.min(data.length, start + bucketSize)
    let peak = 0
    for (let j = start; j < end; j++) {
      const v = Math.abs(data[j])
      if (v > peak) peak = v
    }
    peaks[i] = peak
  }

  return peaks
}
