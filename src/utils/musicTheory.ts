import { ArpConfig, ChordInversion, ChordQuality, NoteEvent, ScaleMode } from '../types/music';

export const NOTE_NAMES_SHARP = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

export const NOTE_NAMES_FLAT = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const SCALE_DEFINITIONS: Record<
  ScaleMode,
  { label: string; intervals: number[] }
> = {
  major: { label: 'Major (Ionian)', intervals: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Natural Minor', intervals: [0, 2, 3, 5, 7, 8, 10] },
  dorian: { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { label: 'Mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10] },
  harmonicMinor: { label: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11] },
  pentatonicMajor: { label: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
  pentatonicMinor: { label: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
};

export const CHORD_INTERVALS: Record<
  ChordQuality,
  { label: string; suffix: string; intervals: number[] }
> = {
  maj: { label: 'Major', suffix: '', intervals: [0, 4, 7] },
  min: { label: 'Minor', suffix: 'm', intervals: [0, 3, 7] },
  '7': { label: 'Dom 7', suffix: '7', intervals: [0, 4, 7, 10] },
  maj7: { label: 'Maj 7', suffix: 'maj7', intervals: [0, 4, 7, 11] },
  m7: { label: 'Min 7', suffix: 'm7', intervals: [0, 3, 7, 10] },
  dim: { label: 'Dim', suffix: 'dim', intervals: [0, 3, 6] },
  sus2: { label: 'Sus 2', suffix: 'sus2', intervals: [0, 2, 7] },
  sus4: { label: 'Sus 4', suffix: 'sus4', intervals: [0, 5, 7] },
  add9: { label: 'Add 9', suffix: 'add9', intervals: [0, 4, 7, 14] },
};

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number, preferFlat = false): string {
  const octave = Math.floor(midi / 12) - 1;
  const pc = ((midi % 12) + 12) % 12;
  const name = preferFlat ? NOTE_NAMES_FLAT[pc] : NOTE_NAMES_SHARP[pc];
  return `${name}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export function isNoteInScale(
  midi: number,
  rootNote: number,
  scaleMode: ScaleMode
): boolean {
  const pc = ((midi % 12) + 12) % 12;
  const rel = (pc - rootNote + 12) % 12;
  return SCALE_DEFINITIONS[scaleMode].intervals.includes(rel);
}

export function buildChordMidiNotes(
  rootPitchClass: number,
  octave: number,
  quality: ChordQuality,
  inversion: ChordInversion = 0,
  spread = false
): number[] {
  const baseMidi = (octave + 1) * 12 + rootPitchClass;
  const raw = CHORD_INTERVALS[quality].intervals.map((interval) => baseMidi + interval);

  const inverted = [...raw];
  for (let i = 0; i < inversion && i < inverted.length; i++) {
    inverted[i] += 12;
  }
  inverted.sort((a, b) => a - b);

  if (spread && inverted.length >= 3) {
    // Open voicing: raise the 2nd note by an octave
    inverted[1] += 12;
    inverted.sort((a, b) => a - b);
  }
  return inverted;
}

export interface DiatonicChord {
  degree: string;
  rootPc: number;
  quality: ChordQuality;
  symbol: string;
  midiNotes: number[];
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

export function getDiatonicChords(
  rootNote: number,
  scaleMode: ScaleMode,
  octave = 4,
  useSevenths = false
): DiatonicChord[] {
  const scale = SCALE_DEFINITIONS[scaleMode].intervals;
  if (scale.length < 7) {
    // For pentatonic scales, build triads/power/sus chords on each scale tone
    return scale.map((interval, idx) => {
      const pc = (rootNote + interval) % 12;
      const quality: ChordQuality =
        scaleMode === 'pentatonicMinor'
          ? idx === 0 || idx === 3 || idx === 4
            ? 'min'
            : 'maj'
          : idx === 0 || idx === 3 || idx === 4
            ? 'maj'
            : 'min';
      const roman = quality === 'min' ? ROMAN_LOWER[idx] : ROMAN_UPPER[idx];
      return {
        degree: roman,
        rootPc: pc,
        quality,
        symbol: `${NOTE_NAMES_SHARP[pc]}${CHORD_INTERVALS[quality].suffix}`,
        midiNotes: buildChordMidiNotes(pc, octave, quality),
      };
    });
  }

  return scale.map((interval, idx) => {
    const pc = (rootNote + interval) % 12;
    const third = scale[(idx + 2) % 7] + (idx + 2 >= 7 ? 12 : 0) - interval;
    const fifth = scale[(idx + 4) % 7] + (idx + 4 >= 7 ? 12 : 0) - interval;
    const seventh = scale[(idx + 6) % 7] + (idx + 6 >= 7 ? 12 : 0) - interval;

    let quality: ChordQuality = 'maj';
    let degree = ROMAN_UPPER[idx];

    if (third === 3 && fifth === 6) {
      quality = 'dim';
      degree = `${ROMAN_LOWER[idx]}°`;
    } else if (third === 3 && fifth === 7) {
      quality = useSevenths && seventh === 10 ? 'm7' : 'min';
      degree = ROMAN_LOWER[idx];
    } else if (third === 4 && fifth === 7) {
      if (useSevenths) {
        if (seventh === 11) quality = 'maj7';
        else if (seventh === 10) quality = '7';
        else quality = 'maj';
      } else {
        quality = 'maj';
      }
      degree = ROMAN_UPPER[idx];
    } else if (third === 4 && fifth === 8) {
      // Augmented in harmonic minor; map cleanly to maj/add9 fallback
      quality = 'maj';
      degree = `${ROMAN_UPPER[idx]}+`;
    }

    return {
      degree,
      rootPc: pc,
      quality,
      symbol: `${NOTE_NAMES_SHARP[pc]}${CHORD_INTERVALS[quality].suffix}`,
      midiNotes: buildChordMidiNotes(pc, octave, quality),
    };
  });
}

export function generateArpSequence(
  heldNotes: number[],
  config: ArpConfig
): number[] {
  if (heldNotes.length === 0) return [];
  const baseSorted =
    config.direction === 'order'
      ? [...heldNotes]
      : [...new Set(heldNotes)].sort((a, b) => a - b);

  const expanded: number[] = [];
  for (let oct = 0; oct < config.octaves; oct++) {
    for (const note of baseSorted) {
      const shifted = note + oct * 12;
      if (shifted <= 108) {
        expanded.push(shifted);
      }
    }
  }

  if (expanded.length === 0) return [];

  switch (config.direction) {
    case 'up':
    case 'order':
      return expanded;
    case 'down':
      return [...expanded].reverse();
    case 'updown': {
      if (expanded.length === 1) return expanded;
      const down = [...expanded].slice(1, -1).reverse();
      return [...expanded, ...down];
    }
    case 'random':
      return expanded;
  }
}

// Convert MIDI note to diatonic staff step (C4 = 28 -> C0=0, D0=1, ..., C4 = 4*7 = 28)
// Uses sharp spelling by default, or flat spelling for flat keys
const SHARP_DIATONIC_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const SHARP_ACCIDENTALS = [false, true, false, true, false, false, true, false, true, false, true, false];

const FLAT_DIATONIC_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const FLAT_ACCIDENTALS = [false, true, false, true, false, false, true, false, true, false, true, false];

export interface StaffNotePosition {
  diatonicStep: number; // C4 (middle C) = 28
  accidental: 'sharp' | 'flat' | null;
  clef: 'treble' | 'bass';
}

export function midiToStaffPosition(
  midi: number,
  preferFlat = false
): StaffNotePosition {
  const octave = Math.floor(midi / 12) - 1;
  const pc = ((midi % 12) + 12) % 12;

  const stepInOctave = preferFlat
    ? FLAT_DIATONIC_STEPS[pc]
    : SHARP_DIATONIC_STEPS[pc];
  const hasAcc = preferFlat ? FLAT_ACCIDENTALS[pc] : SHARP_ACCIDENTALS[pc];

  const diatonicStep = octave * 7 + stepInOctave;
  const clef: 'treble' | 'bass' = midi >= 60 ? 'treble' : 'bass';

  return {
    diatonicStep,
    accidental: hasAcc ? (preferFlat ? 'flat' : 'sharp') : null,
    clef,
  };
}

// QWERTY keyboard mapping starting from C of active octave
// Lower row: A W S E D F T G Y H U J K O L P ; '
export const QWERTY_KEY_MAP: Record<string, number> = {
  a: 0, // C
  w: 1, // C#
  s: 2, // D
  e: 3, // D#
  d: 4, // E
  f: 5, // F
  t: 6, // F#
  g: 7, // G
  y: 8, // G#
  h: 9, // A
  u: 10, // A#
  j: 11, // B
  k: 12, // C+1
  o: 13, // C#+1
  l: 14, // D+1
  p: 15, // D#+1
  ';': 16, // E+1
  "'": 17, // F+1
};

export const MIDI_TO_QWERTY_LABEL: Record<number, string> = Object.entries(
  QWERTY_KEY_MAP
).reduce(
  (acc, [key, offset]) => {
    acc[offset] = key.toUpperCase();
    return acc;
  },
  {} as Record<number, string>
);

export interface DetectedChord {
  symbol: string;
  rootPc: number;
  bassPc: number;
  qualityLabel: string;
  isChord: boolean;
  chordPcs: number[];
}

interface ChordTemplate {
  suffix: string;
  label: string;
  intervals: number[];
  priority: number;
}

const CHORD_TEMPLATES: ChordTemplate[] = [
  { suffix: '', label: 'Major', intervals: [0, 4, 7], priority: 10 },
  { suffix: 'm', label: 'Minor', intervals: [0, 3, 7], priority: 10 },
  { suffix: 'maj7', label: 'Major 7', intervals: [0, 4, 7, 11], priority: 12 },
  { suffix: 'm7', label: 'Minor 7', intervals: [0, 3, 7, 10], priority: 12 },
  { suffix: '7', label: 'Dominant 7', intervals: [0, 4, 7, 10], priority: 11 },
  { suffix: 'dim', label: 'Diminished', intervals: [0, 3, 6], priority: 9 },
  { suffix: 'dim7', label: 'Diminished 7', intervals: [0, 3, 6, 9], priority: 11 },
  { suffix: 'm7b5', label: 'Half-Dim 7', intervals: [0, 3, 6, 10], priority: 11 },
  { suffix: 'aug', label: 'Augmented', intervals: [0, 4, 8], priority: 8 },
  { suffix: 'sus4', label: 'Suspended 4', intervals: [0, 5, 7], priority: 9 },
  { suffix: 'sus2', label: 'Suspended 2', intervals: [0, 2, 7], priority: 8 },
  { suffix: '6', label: 'Major 6', intervals: [0, 4, 7, 9], priority: 9 },
  { suffix: 'm6', label: 'Minor 6', intervals: [0, 3, 7, 9], priority: 9 },
  { suffix: 'm(maj7)', label: 'Minor Maj7', intervals: [0, 3, 7, 11], priority: 10 },
  { suffix: 'add9', label: 'Add 9', intervals: [0, 4, 7, 2], priority: 10 },
  { suffix: 'm(add9)', label: 'Minor Add 9', intervals: [0, 3, 7, 2], priority: 10 },
  { suffix: 'maj9', label: 'Major 9', intervals: [0, 4, 7, 11, 2], priority: 12 },
  { suffix: '9', label: 'Dominant 9', intervals: [0, 4, 7, 10, 2], priority: 11 },
  { suffix: 'm9', label: 'Minor 9', intervals: [0, 3, 7, 10, 2], priority: 11 },
  { suffix: '7sus4', label: '7 Sus 4', intervals: [0, 5, 7, 10], priority: 10 },
  // Incomplete voicings (omitted 5th)
  { suffix: 'maj7', label: 'Major 7 (no5)', intervals: [0, 4, 11], priority: 7 },
  { suffix: 'm7', label: 'Minor 7 (no5)', intervals: [0, 3, 10], priority: 7 },
  { suffix: '7', label: 'Dom 7 (no5)', intervals: [0, 4, 10], priority: 7 },
  { suffix: '5', label: 'Power', intervals: [0, 7], priority: 6 },
];

export function detectChordFromMidiNotes(
  midiNotes: number[],
  preferFlat = false
): DetectedChord | null {
  if (!midiNotes || midiNotes.length === 0) return null;

  const sorted = [...new Set(midiNotes)].sort((a, b) => a - b);
  const bassPc = ((sorted[0] % 12) + 12) % 12;
  const pcs = Array.from(new Set(sorted.map((m) => ((m % 12) + 12) % 12)));
  const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;

  if (pcs.length === 1) {
    return {
      symbol: names[pcs[0]],
      rootPc: pcs[0],
      bassPc,
      qualityLabel: 'Note',
      isChord: false,
      chordPcs: pcs,
    };
  }

  let bestScore = -Infinity;
  let bestRoot = bassPc;
  let bestTemplate: ChordTemplate | null = null;

  for (const candidateRoot of pcs) {
    const relSet = new Set(pcs.map((pc) => (pc - candidateRoot + 12) % 12));

    for (const tpl of CHORD_TEMPLATES) {
      const tplSet = new Set(tpl.intervals);
      let matched = 0;
      let extra = 0;

      for (const interval of relSet) {
        if (tplSet.has(interval)) matched++;
        else extra++;
      }

      const missing = tpl.intervals.length - matched;

      if (extra > 1 || missing > 1) continue;
      if (pcs.length === 2 && (extra > 0 || missing > 0)) continue;

      let score =
        (extra === 0 && missing === 0 ? 100 : 40) +
        tpl.priority +
        matched * 6 -
        extra * 22 -
        missing * 18;

      if (candidateRoot === bassPc) {
        score += 18;
      }

      if (score > bestScore) {
        bestScore = score;
        bestRoot = candidateRoot;
        bestTemplate = tpl;
      }
    }
  }

  if (!bestTemplate) {
    if (pcs.length === 2) {
      const interval = (pcs[1] - pcs[0] + 12) % 12;
      if (interval === 4) {
        return {
          symbol: `${names[pcs[0]]}`,
          rootPc: pcs[0],
          bassPc,
          qualityLabel: 'Major 3rd',
          isChord: true,
          chordPcs: pcs,
        };
      }
      if (interval === 3) {
        return {
          symbol: `${names[pcs[0]]}m`,
          rootPc: pcs[0],
          bassPc,
          qualityLabel: 'Minor 3rd',
          isChord: true,
          chordPcs: pcs,
        };
      }
    }
    return {
      symbol: pcs.map((pc) => names[pc]).join('+'),
      rootPc: bassPc,
      bassPc,
      qualityLabel: 'Cluster',
      isChord: true,
      chordPcs: pcs,
    };
  }

  const rootName = names[bestRoot];
  const bassName = names[bassPc];
  const showSlash = bestRoot !== bassPc && pcs.length >= 3;
  const symbol = showSlash
    ? `${rootName}${bestTemplate.suffix}/${bassName}`
    : `${rootName}${bestTemplate.suffix}`;

  return {
    symbol,
    rootPc: bestRoot,
    bassPc,
    qualityLabel: bestTemplate.label,
    isChord: true,
    chordPcs: pcs,
  };
}

export const SCALE_QWERTY_KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"];

export interface ChordScaleInfo {
  rootPc: number;
  scaleLabel: string;
  intervals: number[];
  chordTonePcs: number[];
  midiNotesForOctaveRange: (baseOctave: number, count?: number) => number[];
}

function identifyModeName(intervals: number[]): string {
  const key = intervals.join(',');
  switch (key) {
    case '0,2,4,5,7,9,11':
      return 'Major (Ionian)';
    case '0,2,3,5,7,9,10':
      return 'Dorian';
    case '0,1,3,5,7,8,10':
      return 'Phrygian';
    case '0,2,4,6,7,9,11':
      return 'Lydian';
    case '0,2,4,5,7,9,10':
      return 'Mixolydian';
    case '0,2,3,5,7,8,10':
      return 'Natural Minor';
    case '0,1,3,5,6,8,10':
      return 'Locrian';
    case '0,2,3,5,7,8,11':
      return 'Harmonic Minor';
    default:
      return 'Chord Scale';
  }
}

export function getScaleForChord(
  chord: DetectedChord | null,
  projectRoot: number,
  projectScale: ScaleMode,
  preferFlat = false
): ChordScaleInfo {
  const names = preferFlat ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const projIntervals = SCALE_DEFINITIONS[projectScale].intervals;
  const projPcs = new Set(projIntervals.map((iv) => (projectRoot + iv) % 12));

  let rootPc = projectRoot;
  let intervals = projIntervals;
  let chordTonePcs: number[] = [
    projectRoot,
    (projectRoot + projIntervals[2 % projIntervals.length]) % 12,
    (projectRoot + projIntervals[4 % projIntervals.length]) % 12,
  ];
  let scaleLabel = `${names[projectRoot]} ${SCALE_DEFINITIONS[projectScale].label}`;

  if (chord) {
    rootPc = chord.rootPc;
    chordTonePcs = chord.chordPcs;

    // Check if every tone of the current chord fits in the project scale
    const fitsProjectScale =
      projIntervals.length >= 7 &&
      chord.chordPcs.every((pc) => projPcs.has(pc));

    if (fitsProjectScale) {
      // Derive the exact diatonic mode rooted on chord.rootPc
      intervals = Array.from(projPcs)
        .map((pc) => (pc - rootPc + 12) % 12)
        .sort((a, b) => a - b);
      scaleLabel = `${names[rootPc]} ${identifyModeName(intervals)}`;
    } else {
      // Non-diatonic / custom chord: choose standard chord-scale mapping
      const q = chord.qualityLabel.toLowerCase();
      if (q.includes('dominant') || q.includes('dom') || q.includes('7 sus')) {
        intervals = [0, 2, 4, 5, 7, 9, 10];
        scaleLabel = `${names[rootPc]} Mixolydian`;
      } else if (q.includes('half-dim')) {
        intervals = [0, 1, 3, 5, 6, 8, 10];
        scaleLabel = `${names[rootPc]} Locrian`;
      } else if (q.includes('diminished 7') || q === 'diminished') {
        intervals = [0, 2, 3, 5, 6, 8, 9, 11];
        scaleLabel = `${names[rootPc]} Diminished`;
      } else if (q.includes('augmented')) {
        intervals = [0, 2, 4, 6, 8, 9, 11];
        scaleLabel = `${names[rootPc]} Lydian Aug`;
      } else if (q.includes('minor 7') || q.includes('minor 6') || q.includes('minor 9')) {
        intervals = [0, 2, 3, 5, 7, 9, 10];
        scaleLabel = `${names[rootPc]} Dorian`;
      } else if (q.includes('minor')) {
        intervals = [0, 2, 3, 5, 7, 8, 10];
        scaleLabel = `${names[rootPc]} Natural Minor`;
      } else if (q.includes('major 7') || q.includes('major 9')) {
        intervals = [0, 2, 4, 5, 7, 9, 11];
        scaleLabel = `${names[rootPc]} Major`;
      } else {
        intervals = [0, 2, 4, 5, 7, 9, 11];
        scaleLabel = `${names[rootPc]} Major`;
      }
    }
  }

  return {
    rootPc,
    scaleLabel,
    intervals,
    chordTonePcs,
    midiNotesForOctaveRange: (baseOctave: number, count = 18) => {
      const notes: number[] = [];
      let oct = baseOctave;
      while (notes.length < count && oct <= 7) {
        const octBase = (oct + 1) * 12 + rootPc;
        for (const iv of intervals) {
          const midi = octBase + iv;
          if (midi >= 24 && midi <= 108 && notes.length < count) {
            notes.push(midi);
          }
        }
        oct++;
      }
      return notes;
    },
  };
}

export interface BarChordSegment {
  startLocalStep: number;
  endLocalStep: number;
  midiNotes: number[];
  symbol: string;
}

export function extractBarChordSegments(
  notes: NoteEvent[],
  barStart: number,
  preferFlat = false
): BarChordSegment[] {
  const barEnd = barStart + 16;
  const barNotes = notes.filter(
    (n) => n.step < barEnd && n.step + n.durationSteps > barStart
  );
  if (barNotes.length === 0) return [];

  const rawSegments: Array<{
    startLocalStep: number;
    endLocalStep: number;
    midiNotes: number[];
    key: string;
  }> = [];

  for (let s = 0; s < 16; s++) {
    const absStep = barStart + s;
    const sounding = Array.from(
      new Set(
        barNotes
          .filter((n) => absStep >= n.step && absStep < n.step + n.durationSteps)
          .map((n) => n.midi)
      )
    ).sort((a, b) => a - b);

    if (sounding.length === 0) continue;

    const attackCount = barNotes.filter((n) => n.step === absStep).length;
    const key = sounding.join(',');
    const prev = rawSegments[rawSegments.length - 1];

    if (
      !prev ||
      prev.endLocalStep !== s ||
      prev.key !== key ||
      attackCount >= 2
    ) {
      rawSegments.push({
        startLocalStep: s,
        endLocalStep: s + 1,
        midiNotes: sounding,
        key,
      });
    } else {
      prev.endLocalStep = s + 1;
    }
  }

  if (rawSegments.length === 0) return [];

  // Extend each chord segment smoothly until the next chord change starts (filling gaps after chord stabs)
  return rawSegments.map((seg, idx) => {
    const next = rawSegments[idx + 1];
    const endLocalStep = next ? next.startLocalStep : 16;
    const detected = detectChordFromMidiNotes(seg.midiNotes, preferFlat);
    const symbol = detected
      ? detected.symbol
      : midiToNoteName(seg.midiNotes[0], preferFlat);

    return {
      startLocalStep: seg.startLocalStep,
      endLocalStep,
      midiNotes: seg.midiNotes,
      symbol,
    };
  });
}

export type ChordMatchMode = 'chordTones' | 'chordScale';

export function findNearestMidiInPitchClasses(
  midi: number,
  allowedPcs: number[],
  excludedMidis?: Set<number>
): number {
  if (allowedPcs.length === 0) return midi;
  const allowedSet = new Set(allowedPcs.map((pc) => ((pc % 12) + 12) % 12));
  const clamped = Math.max(21, Math.min(108, Math.round(midi)));

  const currentPc = ((clamped % 12) + 12) % 12;
  if (allowedSet.has(currentPc) && !excludedMidis?.has(clamped)) {
    return clamped;
  }

  let firstMatchIgnoringExcluded: number | null = null;

  for (let dist = 0; dist <= 24; dist++) {
    const candidates = dist === 0 ? [clamped] : [clamped - dist, clamped + dist];
    for (const candidate of candidates) {
      if (candidate < 21 || candidate > 108) continue;
      const pc = ((candidate % 12) + 12) % 12;
      if (!allowedSet.has(pc)) continue;

      if (firstMatchIgnoringExcluded === null) {
        firstMatchIgnoringExcluded = candidate;
      }
      if (!excludedMidis?.has(candidate)) {
        return candidate;
      }
    }
  }

  return firstMatchIgnoringExcluded ?? clamped;
}

export function adjustNotesToChord(
  notes: NoteEvent[],
  targetChordMidiNotes: number[],
  options: {
    mode: ChordMatchMode;
    projectRoot: number;
    projectScale: ScaleMode;
    preferFlat?: boolean;
    maxSteps?: number;
  }
): { notes: NoteEvent[]; changedCount: number; totalEvaluated: number } {
  if (notes.length === 0 || targetChordMidiNotes.length === 0) {
    return { notes, changedCount: 0, totalEvaluated: 0 };
  }

  const chordPcs = Array.from(
    new Set(targetChordMidiNotes.map((m) => ((m % 12) + 12) % 12))
  );

  let allowedPcs = chordPcs;
  if (options.mode === 'chordScale') {
    const detected = detectChordFromMidiNotes(
      targetChordMidiNotes,
      Boolean(options.preferFlat)
    );
    const scaleInfo = getScaleForChord(
      detected,
      options.projectRoot,
      options.projectScale,
      Boolean(options.preferFlat)
    );
    allowedPcs = Array.from(
      new Set(scaleInfo.intervals.map((iv) => (scaleInfo.rootPc + iv) % 12))
    );
  }

  const stepLimit = options.maxSteps ?? Infinity;

  // Track occupied MIDI notes per step so polyphonic stacks don't collapse onto one pitch
  const usedByStep = new Map<number, Set<number>>();
  const sortedIndices = notes
    .map((n, idx) => ({ idx, step: n.step, midi: n.midi }))
    .sort((a, b) => a.step - b.step || a.midi - b.midi);

  const nextMidis = notes.map((n) => n.midi);
  let changedCount = 0;
  let totalEvaluated = 0;

  for (const item of sortedIndices) {
    const orig = notes[item.idx];
    if (orig.step >= stepLimit) continue;
    totalEvaluated++;

    let used = usedByStep.get(orig.step);
    if (!used) {
      used = new Set<number>();
      usedByStep.set(orig.step, used);
    }

    const snapped = findNearestMidiInPitchClasses(orig.midi, allowedPcs, used);
    used.add(snapped);
    if (snapped !== orig.midi) {
      nextMidis[item.idx] = snapped;
      changedCount++;
    }
  }

  if (changedCount === 0) {
    return { notes, changedCount: 0, totalEvaluated };
  }

  const updated = notes.map((n, idx) =>
    nextMidis[idx] === n.midi ? n : { ...n, midi: nextMidis[idx] }
  );

  return { notes: updated, changedCount, totalEvaluated };
}

