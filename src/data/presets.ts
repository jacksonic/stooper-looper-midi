import {
  ArpConfig,
  DrumKitId,
  DrumPadId,
  DrumPattern,
  ProjectState,
  SynthParams,
  SynthPresetId,
  Track,
} from '../types/music';

export const TRACK_COLORS = [
  '#F59E0B', // Amber
  '#38BDF8', // Sky
  '#10B981', // Emerald
  '#EC4899', // Rose
  '#A78BFA', // Violet
  '#FB923C', // Orange
];

export const SYNTH_PRESETS: Record<
  SynthPresetId,
  { label: string; params: SynthParams }
> = {
  'analog-poly': {
    label: 'Analog Poly',
    params: {
      presetId: 'analog-poly',
      waveform: 'sawtooth',
      subMix: 0.25,
      detune: 12,
      cutoff: 2600,
      resonance: 2.2,
      attack: 0.015,
      decay: 0.35,
      sustain: 0.55,
      release: 0.28,
      reverbSend: 0.28,
      delaySend: 0.18,
    },
  },
  'sub-bass': {
    label: 'Sub Bass',
    params: {
      presetId: 'sub-bass',
      waveform: 'triangle',
      subMix: 0.65,
      detune: 4,
      cutoff: 680,
      resonance: 3.0,
      attack: 0.008,
      decay: 0.25,
      sustain: 0.65,
      release: 0.14,
      reverbSend: 0.04,
      delaySend: 0.0,
    },
  },
  'warm-pad': {
    label: 'Warm Pad',
    params: {
      presetId: 'warm-pad',
      waveform: 'sawtooth',
      subMix: 0.35,
      detune: 18,
      cutoff: 1450,
      resonance: 1.4,
      attack: 0.24,
      decay: 0.65,
      sustain: 0.78,
      release: 0.75,
      reverbSend: 0.52,
      delaySend: 0.22,
    },
  },
  'fm-bell': {
    label: 'Glass Bell',
    params: {
      presetId: 'fm-bell',
      waveform: 'sine',
      subMix: 0.15,
      detune: 7,
      cutoff: 5200,
      resonance: 1.8,
      attack: 0.005,
      decay: 0.55,
      sustain: 0.22,
      release: 0.65,
      reverbSend: 0.45,
      delaySend: 0.35,
    },
  },
  'pluck-lead': {
    label: 'Pluck Lead',
    params: {
      presetId: 'pluck-lead',
      waveform: 'square',
      subMix: 0.2,
      detune: 9,
      cutoff: 3400,
      resonance: 3.4,
      attack: 0.004,
      decay: 0.22,
      sustain: 0.18,
      release: 0.18,
      reverbSend: 0.24,
      delaySend: 0.32,
    },
  },
  'acid-saw': {
    label: 'Acid Resonance',
    params: {
      presetId: 'acid-saw',
      waveform: 'sawtooth',
      subMix: 0.1,
      detune: 3,
      cutoff: 1150,
      resonance: 9.5,
      attack: 0.004,
      decay: 0.19,
      sustain: 0.12,
      release: 0.1,
      reverbSend: 0.12,
      delaySend: 0.26,
    },
  },
};

export interface DrumPadMeta {
  id: DrumPadId;
  label: string;
  shortLabel: string;
  gmMidi: number;
  shortcut: string;
  accentColor: string;
}

export const DRUM_PADS: DrumPadMeta[] = [
  { id: 'clap', label: 'Clap', shortLabel: 'CLP', gmMidi: 39, shortcut: '5', accentColor: '#F59E0B' },
  { id: 'tomLow', label: 'Low Tom', shortLabel: 'TOM', gmMidi: 45, shortcut: '6', accentColor: '#38BDF8' },
  { id: 'rim', label: 'Rimshot', shortLabel: 'RIM', gmMidi: 37, shortcut: '7', accentColor: '#A78BFA' },
  { id: 'crash', label: 'Crash', shortLabel: 'CRS', gmMidi: 49, shortcut: '8', accentColor: '#EC4899' },
  { id: 'kick', label: 'Kick', shortLabel: 'KCK', gmMidi: 36, shortcut: '1', accentColor: '#EF4444' },
  { id: 'snare', label: 'Snare', shortLabel: 'SNR', gmMidi: 38, shortcut: '2', accentColor: '#F97316' },
  { id: 'closedHat', label: 'Closed Hat', shortLabel: 'CHH', gmMidi: 42, shortcut: '3', accentColor: '#10B981' },
  { id: 'openHat', label: 'Open Hat', shortLabel: 'OHH', gmMidi: 46, shortcut: '4', accentColor: '#14B8A6' },
];

export const DRUM_KITS: Record<DrumKitId, { label: string }> = {
  '808': { label: 'Analog 808' },
  '909': { label: 'Crisp 909' },
  lofi: { label: 'Lo-Fi Tape' },
  electro: { label: 'Electro FM' },
};

export function createEmptyDrumPattern(totalSteps = 64): DrumPattern {
  return {
    kick: new Array(totalSteps).fill(0),
    snare: new Array(totalSteps).fill(0),
    closedHat: new Array(totalSteps).fill(0),
    openHat: new Array(totalSteps).fill(0),
    clap: new Array(totalSteps).fill(0),
    tomLow: new Array(totalSteps).fill(0),
    rim: new Array(totalSteps).fill(0),
    crash: new Array(totalSteps).fill(0),
  };
}

export function createDefaultDrumVolumes(): Record<DrumPadId, number> {
  return {
    kick: 0.95,
    snare: 0.85,
    closedHat: 0.72,
    openHat: 0.7,
    clap: 0.78,
    tomLow: 0.8,
    rim: 0.75,
    crash: 0.62,
  };
}

export function createDefaultDrumMutes(): Record<DrumPadId, boolean> {
  return {
    kick: false,
    snare: false,
    closedHat: false,
    openHat: false,
    clap: false,
    tomLow: false,
    rim: false,
    crash: false,
  };
}

export const DEFAULT_ARP_CONFIG: ArpConfig = {
  enabled: false,
  direction: 'up',
  rate: '1/16',
  octaves: 2,
  gate: 0.65,
  latch: false,
};

export function createSynthTrack(
  id: string,
  name: string,
  color: string,
  presetId: SynthPresetId = 'analog-poly'
): Track {
  return {
    id,
    name,
    type: 'synth',
    color,
    volume: 0.78,
    pan: 0,
    muted: false,
    solo: false,
    armed: false,
    synth: { ...SYNTH_PRESETS[presetId].params },
    arp: { ...DEFAULT_ARP_CONFIG },
    notes: [],
    drumKit: '808',
    drumPattern: createEmptyDrumPattern(64),
    drumPadVolumes: createDefaultDrumVolumes(),
    drumPadMutes: createDefaultDrumMutes(),
  };
}

export function createDrumTrack(
  id: string,
  name = 'Drums',
  color = '#10B981',
  drumKit: DrumKitId = '808'
): Track {
  return {
    id,
    name,
    type: 'drums',
    color,
    volume: 0.85,
    pan: 0,
    muted: false,
    solo: false,
    armed: false,
    synth: { ...SYNTH_PRESETS['analog-poly'].params },
    arp: { ...DEFAULT_ARP_CONFIG },
    notes: [],
    drumKit,
    drumPattern: createEmptyDrumPattern(64),
    drumPadVolumes: createDefaultDrumVolumes(),
    drumPadMutes: createDefaultDrumMutes(),
  };
}

function makeSteps(length: number, hits: Record<number, number>): number[] {
  const arr = new Array(length).fill(0);
  for (const [stepStr, vel] of Object.entries(hits)) {
    const step = Number(stepStr);
    if (step >= 0 && step < length) arr[step] = vel;
  }
  return arr;
}

export function getDemoProjects(): Record<string, ProjectState> {
  // Demo 1: Midnight Pulse (2 bars, 118 BPM, A Minor)
  const leadTrack = createSynthTrack('trk-lead', 'Pluck Arp', '#F59E0B', 'pluck-lead');
  leadTrack.notes = [
    { id: 'n1', midi: 69, step: 0, durationSteps: 2, velocity: 100 },
    { id: 'n2', midi: 72, step: 2, durationSteps: 2, velocity: 92 },
    { id: 'n3', midi: 76, step: 4, durationSteps: 2, velocity: 105 },
    { id: 'n4', midi: 79, step: 6, durationSteps: 2, velocity: 96 },
    { id: 'n5', midi: 76, step: 8, durationSteps: 2, velocity: 94 },
    { id: 'n6', midi: 72, step: 10, durationSteps: 2, velocity: 88 },
    { id: 'n7', midi: 74, step: 12, durationSteps: 2, velocity: 98 },
    { id: 'n8', midi: 72, step: 14, durationSteps: 2, velocity: 90 },
    { id: 'n9', midi: 67, step: 16, durationSteps: 2, velocity: 100 },
    { id: 'n10', midi: 71, step: 18, durationSteps: 2, velocity: 92 },
    { id: 'n11', midi: 74, step: 20, durationSteps: 2, velocity: 104 },
    { id: 'n12', midi: 79, step: 22, durationSteps: 2, velocity: 98 },
    { id: 'n13', midi: 76, step: 24, durationSteps: 2, velocity: 95 },
    { id: 'n14', midi: 74, step: 26, durationSteps: 2, velocity: 88 },
    { id: 'n15', midi: 71, step: 28, durationSteps: 2, velocity: 92 },
    { id: 'n16', midi: 69, step: 30, durationSteps: 2, velocity: 86 },
  ];

  const padTrack = createSynthTrack('trk-pad', 'Warm Chords', '#38BDF8', 'warm-pad');
  padTrack.volume = 0.58;
  padTrack.armed = true;
  padTrack.notes = [
    // Bar 1: Am7
    { id: 'c1', midi: 57, step: 0, durationSteps: 16, velocity: 85 },
    { id: 'c2', midi: 60, step: 0, durationSteps: 16, velocity: 85 },
    { id: 'c3', midi: 64, step: 0, durationSteps: 16, velocity: 85 },
    { id: 'c4', midi: 67, step: 0, durationSteps: 16, velocity: 82 },
    // Bar 2: Fmaj7 -> G6
    { id: 'c5', midi: 53, step: 16, durationSteps: 8, velocity: 85 },
    { id: 'c6', midi: 60, step: 16, durationSteps: 8, velocity: 85 },
    { id: 'c7', midi: 64, step: 16, durationSteps: 8, velocity: 85 },
    { id: 'c8', midi: 55, step: 24, durationSteps: 8, velocity: 85 },
    { id: 'c9', midi: 59, step: 24, durationSteps: 8, velocity: 85 },
    { id: 'c10', midi: 62, step: 24, durationSteps: 8, velocity: 85 },
  ];

  const bassTrack = createSynthTrack('trk-bass', 'Sub Bass', '#A78BFA', 'sub-bass');
  bassTrack.volume = 0.84;
  bassTrack.notes = [
    { id: 'b1', midi: 45, step: 0, durationSteps: 3, velocity: 112 },
    { id: 'b2', midi: 45, step: 4, durationSteps: 2, velocity: 96 },
    { id: 'b3', midi: 45, step: 8, durationSteps: 3, velocity: 108 },
    { id: 'b4', midi: 48, step: 12, durationSteps: 2, velocity: 100 },
    { id: 'b5', midi: 41, step: 16, durationSteps: 3, velocity: 112 },
    { id: 'b6', midi: 41, step: 20, durationSteps: 2, velocity: 96 },
    { id: 'b7', midi: 43, step: 24, durationSteps: 3, velocity: 110 },
    { id: 'b8', midi: 43, step: 28, durationSteps: 2, velocity: 98 },
  ];

  const drumTrack = createDrumTrack('trk-drums', 'Drum Machine', '#10B981', '808');
  drumTrack.drumPattern = {
    ...createEmptyDrumPattern(64),
    kick: makeSteps(64, { 0: 120, 4: 110, 8: 118, 12: 110, 16: 120, 20: 110, 24: 118, 28: 110, 30: 90 }),
    snare: makeSteps(64, { 4: 105, 12: 110, 20: 105, 28: 112 }),
    clap: makeSteps(64, { 4: 90, 12: 96, 20: 90, 28: 98 }),
    closedHat: makeSteps(64, {
      0: 85, 2: 100, 4: 80, 6: 100, 8: 85, 10: 100, 12: 80, 14: 95,
      16: 85, 18: 100, 20: 80, 22: 100, 24: 85, 26: 100, 28: 80, 30: 105,
    }),
    openHat: makeSteps(64, { 14: 76, 30: 84 }),
    rim: makeSteps(64, { 6: 75, 15: 68, 22: 75 }),
  };

  // Demo 2: Neon Horizon (2 bars, 102 BPM, C Major)
  const keysTrack = createSynthTrack('trk2-keys', 'Poly Chords', '#F59E0B', 'analog-poly');
  keysTrack.armed = true;
  keysTrack.notes = [
    { id: 'k1', midi: 60, step: 0, durationSteps: 6, velocity: 92 },
    { id: 'k2', midi: 64, step: 0, durationSteps: 6, velocity: 92 },
    { id: 'k3', midi: 67, step: 0, durationSteps: 6, velocity: 92 },
    { id: 'k4', midi: 71, step: 0, durationSteps: 6, velocity: 88 },
    { id: 'k5', midi: 62, step: 8, durationSteps: 6, velocity: 90 },
    { id: 'k6', midi: 65, step: 8, durationSteps: 6, velocity: 90 },
    { id: 'k7', midi: 69, step: 8, durationSteps: 6, velocity: 90 },
    { id: 'k8', midi: 72, step: 8, durationSteps: 6, velocity: 86 },
    { id: 'k9', midi: 55, step: 16, durationSteps: 12, velocity: 94 },
    { id: 'k10', midi: 59, step: 16, durationSteps: 12, velocity: 94 },
    { id: 'k11', midi: 62, step: 16, durationSteps: 12, velocity: 94 },
    { id: 'k12', midi: 65, step: 16, durationSteps: 12, velocity: 90 },
  ];

  const bellTrack = createSynthTrack('trk2-bell', 'Glass Arp', '#38BDF8', 'fm-bell');
  bellTrack.arp = { ...DEFAULT_ARP_CONFIG, enabled: true, direction: 'updown', rate: '1/16', octaves: 2 };
  bellTrack.notes = [
    { id: 'gl1', midi: 72, step: 0, durationSteps: 2, velocity: 90 },
    { id: 'gl2', midi: 76, step: 4, durationSteps: 2, velocity: 88 },
    { id: 'gl3', midi: 79, step: 8, durationSteps: 2, velocity: 92 },
    { id: 'gl4', midi: 74, step: 12, durationSteps: 2, velocity: 86 },
    { id: 'gl5', midi: 71, step: 16, durationSteps: 2, velocity: 92 },
    { id: 'gl6', midi: 74, step: 20, durationSteps: 2, velocity: 88 },
    { id: 'gl7', midi: 79, step: 24, durationSteps: 2, velocity: 95 },
    { id: 'gl8', midi: 83, step: 28, durationSteps: 2, velocity: 90 },
  ];

  const drumTrack2 = createDrumTrack('trk2-drums', '909 Groove', '#10B981', '909');
  drumTrack2.drumPattern = {
    ...createEmptyDrumPattern(64),
    kick: makeSteps(64, { 0: 120, 6: 96, 10: 112, 16: 120, 22: 96, 26: 110 }),
    snare: makeSteps(64, { 4: 112, 12: 114, 20: 112, 28: 114 }),
    closedHat: makeSteps(64, {
      0: 88, 2: 75, 4: 88, 6: 75, 8: 88, 10: 75, 12: 88, 14: 75,
      16: 88, 18: 75, 20: 88, 22: 75, 24: 88, 26: 75, 28: 88, 30: 75,
    }),
    tomLow: makeSteps(64, { 14: 90, 15: 95, 30: 95 }),
    crash: makeSteps(64, { 0: 82 }),
  };

  // Blank Template
  const blankSynth = createSynthTrack('trk-blank-1', 'Lead Synth', '#F59E0B', 'analog-poly');
  blankSynth.armed = true;
  const blankDrum = createDrumTrack('trk-blank-drums', 'Drum Machine', '#10B981', '808');

  return {
    midnight: {
      version: 1,
      name: 'Midnight Pulse',
      bpm: 118,
      swing: 0.08,
      bars: 2,
      rootNote: 9, // A
      scaleMode: 'minor',
      tracks: [padTrack, leadTrack, bassTrack, drumTrack],
      selectedTrackId: padTrack.id,
    },
    horizon: {
      version: 1,
      name: 'Neon Horizon',
      bpm: 102,
      swing: 0.14,
      bars: 2,
      rootNote: 0, // C
      scaleMode: 'major',
      tracks: [keysTrack, bellTrack, drumTrack2],
      selectedTrackId: keysTrack.id,
    },
    blank: {
      version: 1,
      name: 'Untitled Session',
      bpm: 120,
      swing: 0,
      bars: 2,
      rootNote: 0,
      scaleMode: 'major',
      tracks: [blankSynth, blankDrum],
      selectedTrackId: blankSynth.id,
    },
  };
}
