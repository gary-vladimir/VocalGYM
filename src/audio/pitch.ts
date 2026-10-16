// McLeod Pitch Method (NSDF) with FFT autocorrelation.
// Pure and dependency-free so it can run inside the AudioWorklet and in tests.

export interface PitchEstimate {
  freq: number; // Hz, 0 when no periodicity found
  clarity: number; // 0..1, height of the chosen NSDF peak
  rms: number;
}

export interface DetectorOptions {
  minFreq?: number;
  maxFreq?: number;
  /** Fraction of the highest NSDF peak a candidate must reach (MPM's k). */
  cutoff?: number;
}

export class PitchDetector {
  readonly size: number;
  private readonly fftSize: number;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly nsdf: Float64Array;
  private readonly x: Float64Array;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;
  private readonly rev: Uint32Array;
  private readonly minLag: number;
  private readonly maxLag: number;
  private readonly cutoff: number;

  constructor(readonly sampleRate: number, size: number, opts: DetectorOptions = {}) {
    this.size = size;
    this.fftSize = nextPow2(size * 2);
    const n = this.fftSize;
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    this.nsdf = new Float64Array(size);
    this.x = new Float64Array(size);
    this.cos = new Float64Array(n / 2);
    this.sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((-2 * Math.PI * i) / n);
      this.sin[i] = Math.sin((-2 * Math.PI * i) / n);
    }
    this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.minLag = Math.max(2, Math.floor(sampleRate / (opts.maxFreq ?? 1600)));
    this.maxLag = Math.min(Math.floor(size / 2), Math.ceil(sampleRate / (opts.minFreq ?? 60)));
    this.cutoff = opts.cutoff ?? 0.9;
  }

  /** `input` must hold at least `size` samples; the last `size` are analysed. */
  detect(input: ArrayLike<number>): PitchEstimate {
    const W = this.size;
    const off = input.length - W;
    const x = this.x;
    let mean = 0;
    for (let i = 0; i < W; i++) mean += input[off + i];
    mean /= W;
    let energy = 0;
    for (let i = 0; i < W; i++) {
      const v = input[off + i] - mean;
      x[i] = v;
      energy += v * v;
    }
    const rms = Math.sqrt(energy / W);
    if (energy < 1e-10) return { freq: 0, clarity: 0, rms };

    // Autocorrelation r(t) = IFFT(|FFT(x)|^2), zero padded to avoid wrap-around.
    const re = this.re;
    const im = this.im;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < W; i++) re[i] = x[i];
    this.fft(re, im);
    for (let i = 0; i < this.fftSize; i++) {
      re[i] = re[i] * re[i] + im[i] * im[i];
      im[i] = 0;
    }
    this.fft(re, im); // power spectrum is real and symmetric, so a forward FFT works as inverse
    const scale = 1 / this.fftSize;

    // NSDF n(t) = 2 r(t) / m(t), m(t) = sum of squares of both overlapping parts.
    const nsdf = this.nsdf;
    let m = 2 * energy;
    const maxLag = this.maxLag;
    for (let t = 0; t <= maxLag + 1 && t < W; t++) {
      if (t > 0) m -= x[t - 1] * x[t - 1] + x[W - t] * x[W - t];
      nsdf[t] = m > 1e-12 ? (2 * re[t] * scale) / m : 0;
    }

    // Key maxima: highest point between each positive-going zero crossing and the next negative one.
    let peaks: number[] = [];
    let t = 1;
    while (t < maxLag && nsdf[t] > 0) t++; // skip the lobe around lag 0
    let best = -1;
    let bestVal = 0;
    for (; t <= maxLag; t++) {
      const v = nsdf[t];
      if (v > 0) {
        if (v > bestVal && nsdf[t - 1] <= v && v >= nsdf[t + 1]) {
          best = t;
          bestVal = v;
        }
      } else if (best >= 0) {
        peaks.push(best);
        best = -1;
        bestVal = 0;
      }
    }
    if (best >= 0) peaks.push(best);
    peaks = peaks.filter((p) => p >= this.minLag);
    if (peaks.length === 0) return { freq: 0, clarity: 0, rms };

    let highest = 0;
    for (const p of peaks) highest = Math.max(highest, nsdf[p]);
    const threshold = this.cutoff * highest;
    const lag = peaks.find((p) => nsdf[p] >= threshold)!;

    // Parabolic interpolation around the chosen lag.
    const a = nsdf[lag - 1];
    const b = nsdf[lag];
    const c = nsdf[lag + 1];
    const denom = a - 2 * b + c;
    let shift = 0;
    let peak = b;
    if (Math.abs(denom) > 1e-12) {
      shift = (0.5 * (a - c)) / denom;
      peak = b - 0.25 * (a - c) * shift;
    }
    return { freq: this.sampleRate / (lag + shift), clarity: Math.min(1, peak), rms };
  }

  private fft(re: Float64Array, im: Float64Array): void {
    const n = this.fftSize;
    const rev = this.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let tmp = re[i];
        re[i] = re[j];
        re[j] = tmp;
        tmp = im[i];
        im[i] = im[j];
        im[j] = tmp;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < half; k++) {
          const wr = this.cos[k * step];
          const wi = this.sin[k * step];
          const p = i + k;
          const q = p + half;
          const tr = re[q] * wr - im[q] * wi;
          const ti = re[q] * wi + im[q] * wr;
          re[q] = re[p] - tr;
          im[q] = im[p] - ti;
          re[p] += tr;
          im[p] += ti;
        }
      }
    }
  }
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}
