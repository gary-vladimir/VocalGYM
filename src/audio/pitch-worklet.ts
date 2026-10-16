// Runs on the audio thread: buffers mic samples and estimates pitch every hop.
import { PitchDetector } from './pitch';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

export interface RawFrame {
  t: number; // AudioContext time of the newest analysed sample
  freq: number;
  clarity: number;
  rms: number;
}

class PitchProcessor extends AudioWorkletProcessor {
  private readonly size = sampleRate > 60000 ? 4096 : 2048;
  private readonly hop = sampleRate > 60000 ? 512 : 256;
  private readonly ring = new Float32Array(this.size);
  private readonly frame = new Float32Array(this.size);
  private writePos = 0;
  private sinceLast = 0;
  private readonly detector = new PitchDetector(sampleRate, this.size, { minFreq: 60, maxFreq: 1500 });

  process(inputs: Float32Array[][]): boolean {
    const channels = inputs[0];
    if (!channels || channels.length === 0) return true;
    const len = channels[0].length;
    for (let i = 0; i < len; i++) {
      // Sum channels: interfaces like the UMC202HD put the mic on one side only.
      let v = 0;
      for (let c = 0; c < channels.length; c++) v += channels[c][i];
      this.ring[this.writePos] = v;
      this.writePos = (this.writePos + 1) % this.size;
    }
    this.sinceLast += len;
    if (this.sinceLast >= this.hop) {
      this.sinceLast = 0;
      const tail = this.size - this.writePos;
      this.frame.set(this.ring.subarray(this.writePos), 0);
      this.frame.set(this.ring.subarray(0, this.writePos), tail);
      const r = this.detector.detect(this.frame);
      // Timestamp the centre of the analysis window, which is what the estimate describes.
      const t = currentTime + len / sampleRate - this.size / 2 / sampleRate;
      this.port.postMessage({ t, freq: r.freq, clarity: r.clarity, rms: r.rms } satisfies RawFrame);
    }
    return true;
  }
}

registerProcessor('pitch-processor', PitchProcessor);
