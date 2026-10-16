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

class AudioEngine {
  ctx: AudioContext | null = null;
  synth: Synth | null = null;
  readonly tracker = new VoiceTracker();
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private listeners = new Set<Listener>();
  private inputLatency = 0.01;
  deviceLabel = '';
  last: PitchSample | null = null;

  get running(): boolean {
    return !!this.stream && this.ctx?.state === 'running';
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

  /** Calls are queued so two screens starting the mic at once never race. */
  start(opts: { deviceId?: string; echoCancellation?: boolean } = {}): Promise<void> {
    const run = this.queue.then(() => this.doStart(opts));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private queue: Promise<void> = Promise.resolve();
  private moduleReady: Promise<void> | null = null;

  private async doStart(opts: { deviceId?: string; echoCancellation?: boolean }): Promise<void> {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.synth = new Synth(this.ctx);
      this.moduleReady = this.ctx.audioWorklet.addModule(workletUrl);
    }
    await this.moduleReady;
    // Resuming only works after a click; don't wait for it here (resume() is called on the first click).
    if (this.ctx.state !== 'running') void this.ctx.resume();
    if (this.stream && (!opts.deviceId || opts.deviceId === this.currentDeviceId())) return;
    this.stopMic();

    const aec = !!opts.echoCancellation;
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: opts.deviceId ? { exact: opts.deviceId } : undefined,
        echoCancellation: aec,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const track = this.stream.getAudioTracks()[0];
    this.deviceLabel = track.label;
    const settings = track.getSettings() as MediaTrackSettings & { latency?: number };
    this.inputLatency = typeof settings.latency === 'number' ? settings.latency : 0.01;

    // No input chosen yet: prefer a real audio interface over the laptop's built-in mic.
    if (!opts.deviceId) {
      const better = (await this.listMics()).find((m) => isInterface(m.label));
      if (better && better.deviceId !== this.currentDeviceId() && !isInterface(this.deviceLabel)) {
        this.stopMic();
        return this.doStart({ ...opts, deviceId: better.deviceId });
      }
    }

    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'pitch-processor', { numberOfInputs: 1, numberOfOutputs: 1, channelCountMode: 'max' });
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.source.connect(this.node).connect(mute).connect(this.ctx.destination);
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

  stopMic(): void {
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

export const engine = new AudioEngine();
