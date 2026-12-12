import { DrumKitId, DrumPadId, SynthParams } from '../types/music';
import { midiToFreq } from '../utils/musicTheory';

export interface AudioBusGraph {
  ctx: BaseAudioContext;
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
  reverbInput: GainNode;
  delayInput: GainNode;
  noiseBuffer: AudioBuffer;
}

function createReverbImpulse(ctx: BaseAudioContext, seconds = 1.9, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const n = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - n, decay);
    }
  }
  return impulse;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1.5): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function createAudioBusGraph(ctx: BaseAudioContext): AudioBusGraph {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.2;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.82;

  compressor.connect(masterGain);
  masterGain.connect(ctx.destination);

  // Algorithmic Stereo Reverb Bus
  const reverbInput = ctx.createGain();
  reverbInput.gain.value = 1.0;
  const convolver = ctx.createConvolver();
  convolver.buffer = createReverbImpulse(ctx, 1.8, 2.8);
  const reverbFilter = ctx.createBiquadFilter();
  reverbFilter.type = 'lowpass';
  reverbFilter.frequency.value = 4800;
  const reverbWet = ctx.createGain();
  reverbWet.gain.value = 0.45;
  reverbInput.connect(convolver);
  convolver.connect(reverbFilter);
  reverbFilter.connect(reverbWet);
  reverbWet.connect(compressor);

  // Stereo Ping-Pong Style Delay Bus
  const delayInput = ctx.createGain();
  delayInput.gain.value = 1.0;
  const delayL = ctx.createDelay(1.0);
  const delayR = ctx.createDelay(1.0);
  delayL.delayTime.value = 0.25;
  delayR.delayTime.value = 0.375;
  const delayFbL = ctx.createGain();
  const delayFbR = ctx.createGain();
  delayFbL.gain.value = 0.32;
  delayFbR.gain.value = 0.28;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 3200;
  const delayWet = ctx.createGain();
  delayWet.gain.value = 0.35;

  delayInput.connect(delayL);
  delayInput.connect(delayR);
  delayL.connect(delayFbL);
  delayFbL.connect(delayR);
  delayR.connect(delayFbR);
  delayFbR.connect(delayL);
  delayL.connect(delayFilter);
  delayR.connect(delayFilter);
  delayFilter.connect(delayWet);
  delayWet.connect(compressor);

  const noiseBuffer = createNoiseBuffer(ctx, 1.5);

  return {
    ctx,
    masterGain,
    compressor,
    reverbInput,
    delayInput,
    noiseBuffer,
  };
}

interface ActiveSustainedVoice {
  stop: (releaseTime?: number) => void;
}

export function triggerSynthNoteTimed(
  graph: AudioBusGraph,
  midi: number,
  velocity: number,
  startTime: number,
  durationSec: number,
  params: SynthParams,
  trackVolume: number,
  trackPan: number
) {
  const { ctx } = graph;
  const freq = midiToFreq(midi);
  const velGain = Math.max(0.05, Math.min(1, velocity / 127));
  const peakGain = 0.24 * velGain * trackVolume;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const subOsc = ctx.createOscillator();

  osc1.type = params.waveform;
  osc2.type = params.waveform;
  subOsc.type = 'sine';

  osc1.frequency.setValueAtTime(freq, startTime);
  osc2.frequency.setValueAtTime(freq, startTime);
  osc1.detune.setValueAtTime(-params.detune, startTime);
  osc2.detune.setValueAtTime(params.detune, startTime);
  subOsc.frequency.setValueAtTime(freq * 0.5, startTime);

  const oscMix1 = ctx.createGain();
  const oscMix2 = ctx.createGain();
  const subGain = ctx.createGain();
  oscMix1.gain.value = 0.52;
  oscMix2.gain.value = 0.52;
  subGain.gain.value = params.subMix * 0.6;

  // Optional FM shimmer for bell preset
  let fmOsc: OscillatorNode | null = null;
  if (params.presetId === 'fm-bell') {
    fmOsc = ctx.createOscillator();
    const fmGain = ctx.createGain();
    fmOsc.frequency.setValueAtTime(freq * 3.0, startTime);
    fmGain.gain.setValueAtTime(freq * 1.4, startTime);
    fmGain.gain.exponentialRampToValueAtTime(1, startTime + Math.max(0.08, params.decay));
    fmOsc.connect(fmGain);
    fmGain.connect(osc1.frequency);
    fmOsc.start(startTime);
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff = Math.max(80, Math.min(14000, params.cutoff));
  const envCutoff = Math.min(16000, baseCutoff * (1.2 + velGain * 1.3));
  filter.Q.setValueAtTime(params.resonance, startTime);
  filter.frequency.setValueAtTime(Math.max(80, baseCutoff * 0.45), startTime);
  filter.frequency.linearRampToValueAtTime(envCutoff, startTime + Math.max(0.005, params.attack));
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(80, baseCutoff),
    startTime + Math.max(0.01, params.attack + params.decay)
  );

  const ampEnv = ctx.createGain();
  const attack = Math.max(0.004, params.attack);
  const decay = Math.max(0.02, params.decay);
  const sustainLevel = Math.max(0.001, peakGain * params.sustain);
  const release = Math.max(0.02, params.release);

  const noteOffTime = startTime + Math.max(0.03, durationSec);

  ampEnv.gain.setValueAtTime(0.0001, startTime);
  ampEnv.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), startTime + attack);

  if (noteOffTime > startTime + attack) {
    const decayEnd = Math.min(noteOffTime, startTime + attack + decay);
    const decayRatio = (decayEnd - (startTime + attack)) / decay;
    const levelAtOff =
      peakGain + (sustainLevel - peakGain) * Math.min(1, decayRatio);
    ampEnv.gain.linearRampToValueAtTime(
      Math.max(0.0001, levelAtOff),
      decayEnd
    );
    if (noteOffTime > decayEnd) {
      ampEnv.gain.setValueAtTime(Math.max(0.0001, sustainLevel), noteOffTime);
    }
  }

  ampEnv.gain.exponentialRampToValueAtTime(0.0001, noteOffTime + release);

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(Math.max(-1, Math.min(1, trackPan)), startTime);

  osc1.connect(oscMix1);
  osc2.connect(oscMix2);
  subOsc.connect(subGain);
  oscMix1.connect(filter);
  oscMix2.connect(filter);
  subGain.connect(filter);
  filter.connect(ampEnv);
  ampEnv.connect(panner);
  panner.connect(graph.compressor);

  if (params.reverbSend > 0.01) {
    const revSend = ctx.createGain();
    revSend.gain.value = params.reverbSend * 0.7;
    panner.connect(revSend);
    revSend.connect(graph.reverbInput);
  }
  if (params.delaySend > 0.01) {
    const delSend = ctx.createGain();
    delSend.gain.value = params.delaySend * 0.55;
    panner.connect(delSend);
    delSend.connect(graph.delayInput);
  }

  const stopAt = noteOffTime + release + 0.04;
  osc1.start(startTime);
  osc2.start(startTime);
  subOsc.start(startTime);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  subOsc.stop(stopAt);
  if (fmOsc) fmOsc.stop(stopAt);
}

export function triggerDrumHit(
  graph: AudioBusGraph,
  padId: DrumPadId,
  velocity: number,
  startTime: number,
  kit: DrumKitId,
  trackVolume: number,
  padVolume: number
) {
  const { ctx, noiseBuffer } = graph;
  const vel = Math.max(0.05, Math.min(1, velocity / 127));
  const level = vel * trackVolume * padVolume;
  if (level <= 0.001) return;

  const outGain = ctx.createGain();
  outGain.gain.setValueAtTime(level, startTime);
  outGain.connect(graph.compressor);

  switch (padId) {
    case 'kick': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startFreq = kit === '909' ? 165 : kit === 'electro' ? 190 : 135;
      const endFreq = kit === '808' ? 42 : kit === 'lofi' ? 48 : 52;
      const decayTime = kit === '808' ? 0.52 : kit === 'lofi' ? 0.28 : 0.34;

      osc.type = kit === 'electro' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + 0.065);

      gain.gain.setValueAtTime(1.15, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + decayTime);

      osc.connect(gain);
      gain.connect(outGain);
      osc.start(startTime);
      osc.stop(startTime + decayTime + 0.03);

      // Click transient
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(1200, startTime);
      clickOsc.frequency.exponentialRampToValueAtTime(120, startTime + 0.015);
      clickGain.gain.setValueAtTime(kit === '909' ? 0.45 : 0.25, startTime);
      clickGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.02);
      clickOsc.connect(clickGain);
      clickGain.connect(outGain);
      clickOsc.start(startTime);
      clickOsc.stop(startTime + 0.025);
      break;
    }

    case 'snare': {
      // Body oscillator
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kit === '808' ? 185 : 210, startTime);
      osc.frequency.exponentialRampToValueAtTime(105, startTime + 0.08);
      oscGain.gain.setValueAtTime(0.65, startTime);
      oscGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);
      osc.connect(oscGain);
      oscGain.connect(outGain);
      osc.start(startTime);
      osc.stop(startTime + 0.16);

      // Snare wire noise
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = kit === 'lofi' ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(kit === 'lofi' ? 1500 : 1200, startTime);
      const nGain = ctx.createGain();
      const nDecay = kit === '808' ? 0.18 : 0.24;
      nGain.gain.setValueAtTime(0.75, startTime);
      nGain.gain.exponentialRampToValueAtTime(0.001, startTime + nDecay);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(outGain);

      const rev = ctx.createGain();
      rev.gain.value = 0.22;
      nGain.connect(rev);
      rev.connect(graph.reverbInput);

      noise.start(startTime);
      noise.stop(startTime + nDecay + 0.02);
      break;
    }

    case 'closedHat':
    case 'openHat': {
      const isOpen = padId === 'openHat';
      const decay = isOpen ? (kit === '808' ? 0.42 : 0.36) : kit === 'lofi' ? 0.045 : 0.065;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(kit === 'lofi' ? 4200 : 6800, startTime);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(9200, startTime);
      bp.Q.value = 1.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(isOpen ? 0.5 : 0.42, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + decay);

      noise.connect(hp);
      hp.connect(bp);
      bp.connect(gain);
      gain.connect(outGain);
      noise.start(startTime);
      noise.stop(startTime + decay + 0.02);
      break;
    }

    case 'clap': {
      const taps = [0, 0.011, 0.022, 0.034];
      taps.forEach((offset, idx) => {
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600, startTime + offset);
        bp.Q.value = 1.6;
        const gain = ctx.createGain();
        const isLast = idx === taps.length - 1;
        const dur = isLast ? 0.2 : 0.025;
        gain.gain.setValueAtTime(isLast ? 0.65 : 0.48, startTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + offset + dur);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(outGain);
        if (isLast) {
          const rev = ctx.createGain();
          rev.gain.value = 0.25;
          gain.connect(rev);
          rev.connect(graph.reverbInput);
        }
        noise.start(startTime + offset);
        noise.stop(startTime + offset + dur + 0.02);
      });
      break;
    }

    case 'tomLow': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kit === 'electro' ? 160 : 125, startTime);
      osc.frequency.exponentialRampToValueAtTime(62, startTime + 0.22);
      gain.gain.setValueAtTime(0.8, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.28);
      osc.connect(gain);
      gain.connect(outGain);
      osc.start(startTime);
      osc.stop(startTime + 0.3);
      break;
    }

    case 'rim': {
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(kit === '808' ? 495 : 440, startTime);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, startTime);
      bp.Q.value = 3.0;
      gain.gain.setValueAtTime(0.58, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.045);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(outGain);
      osc.start(startTime);
      osc.stop(startTime + 0.06);
      break;
    }

    case 'crash': {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, startTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.45, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.95);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(outGain);
      const rev = ctx.createGain();
      rev.gain.value = 0.35;
      gain.connect(rev);
      rev.connect(graph.reverbInput);
      noise.start(startTime);
      noise.stop(startTime + 1.0);
      break;
    }
  }
}

export class LiveAudioEngine {
  private ctx: AudioContext | null = null;
  private graph: AudioBusGraph | null = null;
  private sustainedVoices = new Map<string, ActiveSustainedVoice>();

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.graph = createAudioBusGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getCurrentTime(): number {
    return this.ensureContext().currentTime;
  }

  public getGraph(): AudioBusGraph {
    this.ensureContext();
    return this.graph!;
  }

  public setMasterVolume(vol: number) {
    if (this.graph && this.ctx) {
      this.graph.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, vol)),
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public startLiveNote(
    voiceKey: string,
    midi: number,
    velocity: number,
    params: SynthParams,
    trackVolume: number,
    trackPan: number
  ) {
    this.stopLiveNote(voiceKey);
    const ctx = this.ensureContext();
    const graph = this.graph!;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);
    const velGain = Math.max(0.05, Math.min(1, velocity / 127));
    const peakGain = 0.24 * velGain * trackVolume;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const subOsc = ctx.createOscillator();

    osc1.type = params.waveform;
    osc2.type = params.waveform;
    subOsc.type = 'sine';

    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq, now);
    osc1.detune.setValueAtTime(-params.detune, now);
    osc2.detune.setValueAtTime(params.detune, now);
    subOsc.frequency.setValueAtTime(freq * 0.5, now);

    const mix1 = ctx.createGain();
    const mix2 = ctx.createGain();
    const subGain = ctx.createGain();
    mix1.gain.value = 0.52;
    mix2.gain.value = 0.52;
    subGain.gain.value = params.subMix * 0.6;

    let fmOsc: OscillatorNode | null = null;
    if (params.presetId === 'fm-bell') {
      fmOsc = ctx.createOscillator();
      const fmGain = ctx.createGain();
      fmOsc.frequency.setValueAtTime(freq * 3, now);
      fmGain.gain.setValueAtTime(freq * 1.4, now);
      fmGain.gain.exponentialRampToValueAtTime(1, now + Math.max(0.08, params.decay));
      fmOsc.connect(fmGain);
      fmGain.connect(osc1.frequency);
      fmOsc.start(now);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCutoff = Math.max(80, Math.min(14000, params.cutoff));
    const envCutoff = Math.min(16000, baseCutoff * (1.2 + velGain * 1.3));
    filter.Q.setValueAtTime(params.resonance, now);
    filter.frequency.setValueAtTime(Math.max(80, baseCutoff * 0.45), now);
    filter.frequency.linearRampToValueAtTime(envCutoff, now + Math.max(0.005, params.attack));
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(80, baseCutoff),
      now + Math.max(0.01, params.attack + params.decay)
    );

    const ampEnv = ctx.createGain();
    const attack = Math.max(0.004, params.attack);
    const decay = Math.max(0.02, params.decay);
    const sustainLevel = Math.max(0.001, peakGain * params.sustain);
    ampEnv.gain.setValueAtTime(0.0001, now);
    ampEnv.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), now + attack);
    ampEnv.gain.linearRampToValueAtTime(sustainLevel, now + attack + decay);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, trackPan)), now);

    osc1.connect(mix1);
    osc2.connect(mix2);
    subOsc.connect(subGain);
    mix1.connect(filter);
    mix2.connect(filter);
    subGain.connect(filter);
    filter.connect(ampEnv);
    ampEnv.connect(panner);
    panner.connect(graph.compressor);

    if (params.reverbSend > 0.01) {
      const revSend = ctx.createGain();
      revSend.gain.value = params.reverbSend * 0.7;
      panner.connect(revSend);
      revSend.connect(graph.reverbInput);
    }
    if (params.delaySend > 0.01) {
      const delSend = ctx.createGain();
      delSend.gain.value = params.delaySend * 0.55;
      panner.connect(delSend);
      delSend.connect(graph.delayInput);
    }

    osc1.start(now);
    osc2.start(now);
    subOsc.start(now);

    let stopped = false;
    this.sustainedVoices.set(voiceKey, {
      stop: (customRelease?: number) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        const rel = Math.max(0.02, customRelease ?? params.release);
        ampEnv.gain.cancelScheduledValues(t);
        ampEnv.gain.setValueAtTime(Math.max(0.0001, ampEnv.gain.value), t);
        ampEnv.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        const end = t + rel + 0.04;
        osc1.stop(end);
        osc2.stop(end);
        subOsc.stop(end);
        if (fmOsc) fmOsc.stop(end);
      },
    });
  }

  public stopLiveNote(voiceKey: string) {
    const voice = this.sustainedVoices.get(voiceKey);
    if (voice) {
      voice.stop();
      this.sustainedVoices.delete(voiceKey);
    }
  }

  public stopAllLiveNotes() {
    for (const [key, voice] of this.sustainedVoices.entries()) {
      voice.stop(0.04);
      this.sustainedVoices.delete(key);
    }
  }

  public scheduleSynthNote(
    midi: number,
    velocity: number,
    when: number,
    durationSec: number,
    params: SynthParams,
    trackVolume: number,
    trackPan: number
  ) {
    const graph = this.getGraph();
    triggerSynthNoteTimed(graph, midi, velocity, when, durationSec, params, trackVolume, trackPan);
  }

  public scheduleDrumHit(
    padId: DrumPadId,
    velocity: number,
    when: number,
    kit: DrumKitId,
    trackVolume: number,
    padVolume: number
  ) {
    const graph = this.getGraph();
    triggerDrumHit(graph, padId, velocity, when, kit, trackVolume, padVolume);
  }

  public scheduleMetronome(when: number, isDownbeat: boolean) {
    const ctx = this.ensureContext();
    const graph = this.graph!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, when);
    gain.gain.setValueAtTime(isDownbeat ? 0.24 : 0.14, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
    osc.connect(gain);
    gain.connect(graph.compressor);
    osc.start(when);
    osc.stop(when + 0.05);
  }
}

export const audioEngine = new LiveAudioEngine();
