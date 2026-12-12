export type TrackType = 'synth' | 'drums';

export type WaveformType = 'sine' | 'triangle' | 'sawtooth' | 'square';

export type SynthPresetId =
  | 'analog-poly'
  | 'sub-bass'
  | 'warm-pad'
  | 'fm-bell'
  | 'pluck-lead'
  | 'acid-saw';

export type DrumKitId = '808' | '909' | 'lofi' | 'electro';

export type DrumPadId =
  | 'kick'
  | 'snare'
  | 'closedHat'
  | 'openHat'
  | 'clap'
  | 'tomLow'
  | 'rim'
  | 'crash';

export type ArpDirection = 'up' | 'down' | 'updown' | 'random' | 'order';

export type ArpRate = '1/4' | '1/8' | '1/16' | '1/32' | '1/8T';

export type ScaleMode =
  | 'major'
  | 'minor'
  | 'dorian'
  | 'mixolydian'
  | 'harmonicMinor'
  | 'pentatonicMajor'
  | 'pentatonicMinor';

export type ChordQuality =
  | 'maj'
  | 'min'
  | '7'
  | 'maj7'
  | 'm7'
  | 'dim'
  | 'sus2'
  | 'sus4'
  | 'add9';

export type ChordInversion = 0 | 1 | 2;

export interface SynthParams {
  presetId: SynthPresetId;
  waveform: WaveformType;
  subMix: number; // 0..1
  detune: number; // cents 0..40
  cutoff: number; // Hz 80..12000
  resonance: number; // Q 0.5..16
  attack: number; // sec 0.003..1.5
  decay: number; // sec 0.03..2.0
  sustain: number; // 0..1
  release: number; // sec 0.02..2.5
  reverbSend: number; // 0..1
  delaySend: number; // 0..1
}

export interface ArpConfig {
  enabled: boolean;
  direction: ArpDirection;
  rate: ArpRate;
  octaves: number; // 1..4
  gate: number; // 0.1..1.0
  latch: boolean;
}

export interface NoteEvent {
  id: string;
  midi: number; // 21..108
  step: number; // 0..(bars*16 - 1)
  durationSteps: number; // 1..16
  velocity: number; // 1..127
}

// Drum step map: padId -> array of step indices (0..(bars*16 - 1)) with velocities (0 = off, 1..127 = on)
export type DrumPattern = Record<DrumPadId, number[]>;

export interface Track {
  id: string;
  name: string;
  type: TrackType;
  color: string;
  volume: number; // 0..1
  pan: number; // -1..1
  muted: boolean;
  solo: boolean;
  armed: boolean;
  synth: SynthParams;
  arp: ArpConfig;
  notes: NoteEvent[];
  drumKit: DrumKitId;
  drumPattern: DrumPattern;
  drumPadVolumes: Record<DrumPadId, number>;
  drumPadMutes: Record<DrumPadId, boolean>;
}

export type BarsCount = 1 | 2 | 3 | 4;

export interface SegmentTrackData {
  notes: NoteEvent[];
  drumPattern: DrumPattern;
}

export interface ProjectSegment {
  id: string;
  name: string;
  bars: BarsCount;
  trackPatterns: Record<string, SegmentTrackData>;
}

export interface SegmentClipboard {
  sourceSegmentName: string;
  bars: BarsCount;
  trackPatterns: Record<string, SegmentTrackData>;
}

export interface ProjectState {
  version: number;
  name: string;
  bpm: number;
  swing: number; // 0..0.5
  bars: BarsCount;
  rootNote: number; // 0..11 (C=0..B=11)
  scaleMode: ScaleMode;
  tracks: Track[];
  selectedTrackId: string;
  segments?: ProjectSegment[];
  activeSegmentId?: string;
  playbackScope?: 'segment' | 'song';
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: 'connected' | 'disconnected';
  type: 'input' | 'output';
}

export interface MidiActivityLog {
  id: string;
  timestamp: number;
  type: 'noteOn' | 'noteOff' | 'cc' | 'pitch';
  channel: number;
  data1: number;
  data2: number;
  summary: string;
}

export type BarClipboard =
  | {
      type: 'synth';
      sourceTrackName: string;
      sourceBar: number;
      notes: Array<{
        midi: number;
        localStep: number;
        durationSteps: number;
        velocity: number;
      }>;
    }
  | {
      type: 'drums';
      sourceTrackName: string;
      sourceBar: number;
      patternSlice: Record<DrumPadId, number[]>;
    };

