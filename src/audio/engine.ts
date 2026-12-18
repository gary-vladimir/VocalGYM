// One AudioContext for the whole app: microphone in, pitch frames out, reference sounds out.
import workletUrl from './pitch-worklet.ts?worker&url';
import { Synth } from './synth';
import { VoiceTracker, type PitchSample } from './tracker';
import type { RawFrame } from './pitch-worklet';

type Listener = (s: PitchSample) => void;

export interface MicInfo {
  label: string;
  deviceId: string;
}

/** A recording of the singer, kept in memory only. */
export interface Take {
  blob: Blob;
  /** AudioContext time at which the recording began. */
  startedAt: number;
}

class AudioEngine {
  ctx: AudioContext | null = null;
  synth: Synth | null = null;
  readonly tracker = new VoiceTracker();
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private listeners = new Set<Listener>();
  private inputLatency = 0.01;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private recStartedAt = 0;
  deviceLabel = '';
  last: PitchSample | null = null;

  get running(): boolean {
    return !!this.stream && this.ctx?.state === 'running';
  }

  get hasMic(): boolean {
    return !!this.stream;
  }

  /** Seconds between a sound being scheduled and the singer's answer reaching our timestamps. */
  get roundTrip(): number {
    const ctx = this.ctx;
    if (!ctx) return 0;
    return (ctx.outputLatency || 0) + (ctx.baseLatency || 0) + this.inputLatency;
  }

  /** Seconds between scheduling a sound and the listener hearing it. */
  get outputDelay(): number {
    const ctx = this.ctx;
    if (!ctx) return 0;
    return (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  }

  /** Sound output only (no microphone): enough for demos, the reference tone and listening back. */
  output(): { ctx: AudioContext; synth: Synth } {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.synth = new Synth(this.ctx);
      this.moduleReady = this.ctx.audioWorklet.addModule(workletUrl);
      this.moduleReady.catch(() => undefined);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return { ctx: this.ctx, synth: this.synth! };
  }

  /** Calls are queued so two screens starting the mic at once never race. */
  start(opts: { deviceId?: string; echoCancellation?: boolean } = {}): Promise<void> {
    const run = this.queue.then(() => this.doStart(opts));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private queue: Promise<void> = Promise.resolve();
  private moduleReady: Promise<void> | null = null;

  private async doStart(opts: { deviceId?: string; echoCancellation?: boolean }): Promise<void> {
    // Resuming only works after a click; don't wait for it here (resume() is called on the first click).
    const { ctx } = this.output();
    await this.moduleReady;
    if (this.stream && (!opts.deviceId || opts.deviceId === this.currentDeviceId())) return;
    this.stopMic();

    const aec = !!opts.echoCancellation;
    const ask = (deviceId?: string) =>
      navigator.mediaDevices.getUserMedia({
        audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: aec, noiseSuppression: false, autoGainControl: false },
      });
    try {
      this.stream = await ask(opts.deviceId);
    } catch (e) {
      // The saved input is unplugged: fall back to whatever microphone is there.
      const name = (e as Error).name;
      if (!opts.deviceId || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw e;
      opts = { ...opts, deviceId: undefined };
      this.stream = await ask();
    }
    const track = this.stream.getAudioTracks()[0];
    this.deviceLabel = track.label;
    const settings = track.getSettings() as MediaTrackSettings & { latency?: number };
    this.inputLatency = typeof settings.latency === 'number' ? settings.latency : 0.01;

    // No input chosen yet: prefer a real audio interface over the laptop's built-in mic.
    if (!opts.deviceId) {
      const better = (await this.listMics()).find((m) => isInterface(m.label));
      if (better && better.deviceId !== this.currentDeviceId() && !isInterface(this.deviceLabel)) {
        this.stopMic();
        try {
          return await this.doStart({ ...opts, deviceId: better.deviceId });
        } catch {
          return this.doStart({ ...opts, deviceId: undefined });
        }
      }
    }

    this.source = ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(ctx, 'pitch-processor', { numberOfInputs: 1, numberOfOutputs: 1, channelCountMode: 'max' });
    const mute = ctx.createGain();
    mute.gain.value = 0;
    this.source.connect(this.node).connect(mute).connect(ctx.destination);
    this.tracker.reset();
    this.node.port.onmessage = (e: MessageEvent<RawFrame>) => {
      const s = this.tracker.push(e.data);
      this.last = s;
      for (const l of this.listeners) l(s);
    };
  }

  /** Call from a click handler: browsers only let audio run after a user gesture. */
  resume(): void {
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume();
  }

  get suspended(): boolean {
    return !!this.ctx && this.ctx.state !== 'running';
  }

  currentDeviceId(): string | undefined {
    return this.stream?.getAudioTracks()[0]?.getSettings().deviceId;
  }

  async listMics(): Promise<MicInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput').map((d) => ({ deviceId: d.deviceId, label: d.label || 'Microphone' }));
  }

  onPitch(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** True when a fresh voiced frame arrived within the last `within` seconds. */
  voicedNow(within = 0.15): boolean {
    const s = this.last;
    return !!s && s.voiced && !!this.ctx && this.ctx.currentTime - s.t < within;
  }

  // ── Recording the take, so the singer can listen back. Nothing is written to disk. ──

  startRecording(): void {
    this.cancelRecording();
    if (!this.stream || !this.ctx || typeof MediaRecorder === 'undefined') return;
    try {
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
      this.chunks = [];
      rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.recStartedAt = this.ctx.currentTime;
      rec.onstart = () => (this.recStartedAt = this.ctx!.currentTime);
      rec.start();
      this.recorder = rec;
    } catch {
      this.recorder = null;
    }
  }

  stopRecording(): Promise<Take | null> {
    const rec = this.recorder;
    this.recorder = null;
    if (!rec || rec.state === 'inactive') return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => resolve(this.chunks.length ? { blob: new Blob(this.chunks, { type: rec.mimeType }), startedAt: this.recStartedAt } : null);
      rec.onerror = () => resolve(null);
      rec.stop();
    });
  }

  cancelRecording(): void {
    const rec = this.recorder;
    this.recorder = null;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    }
    this.chunks = [];
  }

  stopMic(): void {
    this.cancelRecording();
    this.node?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node = null;
    this.source = null;
    this.stream = null;
  }
}

/** External interfaces/USB mics, not built-in, phone or virtual devices. */
function isInterface(label: string): boolean {
  if (/built-in|macbook|iphone|continuity|blackhole|loopback|zoom|teams|virtual|^default/i.test(label)) return false;
  return /usb|umc|behringer|focusrite|scarlett|interface|audient|motu|presonus|steinberg|rode|shure|yeti|condenser/i.test(label);
}

/**
 * Decode a take for playback: mixed to mono (interfaces put the mic on one side only)
 * and brought up to a comfortable level.
 */
export async function decodeTake(ctx: AudioContext, blob: Blob): Promise<AudioBuffer> {
  const raw = await ctx.decodeAudioData(await blob.arrayBuffer());
  const out = ctx.createBuffer(1, raw.length, raw.sampleRate);
  const mono = out.getChannelData(0);
  let peak = 0;
  for (let c = 0; c < raw.numberOfChannels; c++) {
    const ch = raw.getChannelData(c);
    for (let i = 0; i < ch.length; i++) mono[i] += ch[i];
  }
  for (let i = 0; i < mono.length; i++) peak = Math.max(peak, Math.abs(mono[i]));
  const gain = peak > 0 ? Math.min(6, 0.7 / peak) : 1;
  for (let i = 0; i < mono.length; i++) mono[i] *= gain;
  return out;
}

export const engine = new AudioEngine();
