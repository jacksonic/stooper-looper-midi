import {
  createDrumTrack,
  createEmptyDrumPattern,
  createSynthTrack,
  TRACK_COLORS,
} from '../data/presets';
import {
  BarsCount,
  DrumKitId,
  DrumPadId,
  DrumPattern,
  NoteEvent,
  ProjectSegment,
  ProjectState,
  ScaleMode,
  SynthPresetId,
} from '../types/music';
import { clampBarsCount, ensureProjectSegments } from './segments';

export interface SpotifyExtractedDrumHit {
  pad: DrumPadId;
  step: number;
  velocity: number;
}

export interface SpotifyExtractedMidiNote {
  midi: number;
  step: number;
  durationSteps: number;
  velocity: number;
}

export interface SpotifyExtractedSegment {
  name: string;
  bars: BarsCount;
  drums: SpotifyExtractedDrumHit[];
  bassNotes: SpotifyExtractedMidiNote[];
  chordNotes: SpotifyExtractedMidiNote[];
  leadNotes: SpotifyExtractedMidiNote[];
}

export interface SpotifyExtractionResponse {
  spotifyTrackId: string;
  spotifyUrl: string;
  songTitle: string;
  artist: string;
  coverUrl: string | null;
  hasAudioPreview: boolean;
  bpm: number;
  rootNote: number;
  scaleMode: ScaleMode;
  swing: number;
  drumKit: DrumKitId;
  bassPreset: SynthPresetId;
  chordsPreset: SynthPresetId;
  leadPreset: SynthPresetId;
  analysisSummary: string;
  sources: Array<{ title: string; uri: string }>;
  segments: SpotifyExtractedSegment[];
}

function buildDrumPatternFromHits(
  hits: SpotifyExtractedDrumHit[],
  maxSteps: number
): DrumPattern {
  const pattern = createEmptyDrumPattern(64);
  for (const hit of hits) {
    if (!(hit.pad in pattern)) continue;
    const step = Math.max(0, Math.min(maxSteps - 1, Math.round(hit.step)));
    const vel = Math.max(1, Math.min(127, Math.round(hit.velocity || 100)));
    pattern[hit.pad][step] = vel;
  }
  return pattern;
}

function buildNoteEvents(
  rawNotes: SpotifyExtractedMidiNote[],
  prefix: string,
  maxSteps: number
): NoteEvent[] {
  const stamp = Date.now();
  return rawNotes.map((n, idx) => {
    const step = Math.max(0, Math.min(maxSteps - 1, Math.round(n.step)));
    const maxDur = Math.max(1, maxSteps - step);
    return {
      id: `${prefix}-${stamp}-${idx}`,
      midi: Math.max(21, Math.min(108, Math.round(n.midi))),
      step,
      durationSteps: Math.max(1, Math.min(maxDur, Math.round(n.durationSteps || 2))),
      velocity: Math.max(1, Math.min(127, Math.round(n.velocity || 92))),
    };
  });
}

export function buildProjectFromSpotifyExtraction(
  data: SpotifyExtractionResponse
): ProjectState {
  const drumsTrack = createDrumTrack(
    'trk-spotify-drums',
    'Drums',
    TRACK_COLORS[2],
    data.drumKit
  );

  const bassTrack = createSynthTrack(
    'trk-spotify-bass',
    'Bass',
    TRACK_COLORS[4],
    data.bassPreset
  );
  bassTrack.volume = 0.84;

  const chordsTrack = createSynthTrack(
    'trk-spotify-chords',
    'Chords',
    TRACK_COLORS[1],
    data.chordsPreset
  );
  chordsTrack.volume = 0.62;

  const leadTrack = createSynthTrack(
    'trk-spotify-lead',
    'Lead',
    TRACK_COLORS[0],
    data.leadPreset
  );
  leadTrack.volume = 0.78;
  leadTrack.armed = true;

  const segments: ProjectSegment[] = data.segments.map((seg, idx) => {
    const bars = clampBarsCount(seg.bars, 4);
    const maxSteps = bars * 16;

    return {
      id: `seg-sp-${idx + 1}-${Date.now()}`,
      name: seg.name || (idx === 0 ? 'Main Groove' : `Section ${idx + 1}`),
      bars,
      trackPatterns: {
        [drumsTrack.id]: {
          notes: [],
          drumPattern: buildDrumPatternFromHits(seg.drums || [], maxSteps),
        },
        [bassTrack.id]: {
          notes: buildNoteEvents(seg.bassNotes || [], `sp-b-${idx}`, maxSteps),
          drumPattern: createEmptyDrumPattern(64),
        },
        [chordsTrack.id]: {
          notes: buildNoteEvents(seg.chordNotes || [], `sp-c-${idx}`, maxSteps),
          drumPattern: createEmptyDrumPattern(64),
        },
        [leadTrack.id]: {
          notes: buildNoteEvents(seg.leadNotes || [], `sp-l-${idx}`, maxSteps),
          drumPattern: createEmptyDrumPattern(64),
        },
      },
    };
  });

  const projectName =
    data.songTitle && data.artist && data.artist !== 'Unknown Artist'
      ? `${data.songTitle} (${data.artist})`.slice(0, 48)
      : (data.songTitle || 'Spotify Import').slice(0, 48);

  const baseProject: ProjectState = {
    version: 1,
    name: projectName,
    bpm: Math.max(40, Math.min(240, Math.round(data.bpm || 120))),
    swing: Math.max(0, Math.min(0.4, Number(data.swing) || 0)),
    bars: segments[0]?.bars || 4,
    rootNote: Math.max(0, Math.min(11, Math.round(data.rootNote || 0))),
    scaleMode: data.scaleMode || 'minor',
    tracks: [drumsTrack, bassTrack, chordsTrack, leadTrack],
    selectedTrackId: leadTrack.id,
    segments,
    activeSegmentId: segments[0]?.id,
    playbackScope: segments.length > 1 ? 'song' : 'segment',
  };

  return ensureProjectSegments(baseProject);
}
