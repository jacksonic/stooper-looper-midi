import { createEmptyDrumPattern } from '../data/presets';
import {
  BarsCount,
  DrumPadId,
  DrumPattern,
  NoteEvent,
  ProjectSegment,
  ProjectState,
  SegmentClipboard,
  SegmentTrackData,
  Track,
} from '../types/music';

export function clampBarsCount(bars: unknown, fallback: BarsCount = 2): BarsCount {
  if (bars === 1 || bars === 2 || bars === 3 || bars === 4) {
    return bars;
  }
  return fallback;
}

export function cloneDrumPattern(pattern?: Partial<DrumPattern>): DrumPattern {
  const full = createEmptyDrumPattern(64);
  if (!pattern) return full;
  for (const padId of Object.keys(full) as DrumPadId[]) {
    const src = pattern[padId];
    if (Array.isArray(src)) {
      for (let i = 0; i < Math.min(64, src.length); i++) {
        full[padId][i] = Math.max(0, Math.min(127, Number(src[i]) || 0));
      }
    }
  }
  return full;
}

export function cloneNotes(notes?: NoteEvent[], freshIds = false): NoteEvent[] {
  if (!Array.isArray(notes)) return [];
  const stamp = Date.now();
  return notes.map((n, idx) => ({
    ...n,
    id: freshIds
      ? `n-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`
      : n.id,
  }));
}

export function cloneSegmentTrackData(
  data?: Partial<SegmentTrackData>,
  freshNoteIds = false
): SegmentTrackData {
  return {
    notes: cloneNotes(data?.notes, freshNoteIds),
    drumPattern: cloneDrumPattern(data?.drumPattern),
  };
}

function buildTrackPatternsFromTracks(
  tracks: Track[]
): Record<string, SegmentTrackData> {
  const map: Record<string, SegmentTrackData> = {};
  for (const trk of tracks) {
    map[trk.id] = {
      notes: cloneNotes(trk.notes),
      drumPattern: cloneDrumPattern(trk.drumPattern),
    };
  }
  return map;
}

export function applySegmentPatternsToTracks(
  tracks: Track[],
  segment: ProjectSegment
): Track[] {
  return tracks.map((trk) => {
    const segData = segment.trackPatterns[trk.id];
    if (!segData) {
      return {
        ...trk,
        notes: [],
        drumPattern: createEmptyDrumPattern(64),
      };
    }
    return {
      ...trk,
      notes: cloneNotes(segData.notes),
      drumPattern: cloneDrumPattern(segData.drumPattern),
    };
  });
}

export function ensureProjectSegments(project: ProjectState): ProjectState {
  const fallbackBars = clampBarsCount(project.bars, 2);

  let rawSegments: ProjectSegment[];
  if (Array.isArray(project.segments) && project.segments.length > 0) {
    rawSegments = project.segments.map((seg, idx) => {
      const normalizedPatterns: Record<string, SegmentTrackData> = {};
      for (const trk of project.tracks) {
        normalizedPatterns[trk.id] = cloneSegmentTrackData(
          seg.trackPatterns?.[trk.id]
        );
      }
      return {
        id: typeof seg.id === 'string' && seg.id ? seg.id : `seg-${idx + 1}`,
        name:
          typeof seg.name === 'string' && seg.name.trim()
            ? seg.name
            : `Segment ${idx + 1}`,
        bars: clampBarsCount(seg.bars, fallbackBars),
        trackPatterns: normalizedPatterns,
      };
    });
  } else {
    rawSegments = [
      {
        id: 'seg-1',
        name: 'Segment 1',
        bars: fallbackBars,
        trackPatterns: buildTrackPatternsFromTracks(project.tracks),
      },
    ];
  }

  const activeSegment =
    rawSegments.find((s) => s.id === project.activeSegmentId) || rawSegments[0];

  const syncedTracks = applySegmentPatternsToTracks(project.tracks, activeSegment);

  return {
    ...project,
    bars: activeSegment.bars,
    tracks: syncedTracks,
    segments: rawSegments,
    activeSegmentId: activeSegment.id,
    playbackScope: project.playbackScope === 'song' ? 'song' : 'segment',
  };
}

export function getProjectSegments(project: ProjectState): ProjectSegment[] {
  if (Array.isArray(project.segments) && project.segments.length > 0) {
    return project.segments;
  }
  return [
    {
      id: 'seg-1',
      name: 'Segment 1',
      bars: clampBarsCount(project.bars, 2),
      trackPatterns: buildTrackPatternsFromTracks(project.tracks),
    },
  ];
}

export function getActiveSegment(project: ProjectState): ProjectSegment {
  const segments = getProjectSegments(project);
  return (
    segments.find((s) => s.id === project.activeSegmentId) || segments[0]
  );
}

export function applyActiveSegmentTracks(
  project: ProjectState,
  nextTracks: Track[],
  nextSelectedTrackId?: string
): ProjectState {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments!;
  const activeId = ensured.activeSegmentId!;

  const updatedPatterns = buildTrackPatternsFromTracks(nextTracks);
  const nextSegments = segments.map((seg) => {
    if (seg.id === activeId) {
      return {
        ...seg,
        trackPatterns: updatedPatterns,
      };
    }
    // Ensure newly added tracks also have empty entries in other segments, and deleted tracks are pruned
    const pruned: Record<string, SegmentTrackData> = {};
    for (const trk of nextTracks) {
      pruned[trk.id] =
        seg.trackPatterns[trk.id] || {
          notes: [],
          drumPattern: createEmptyDrumPattern(64),
        };
    }
    return {
      ...seg,
      trackPatterns: pruned,
    };
  });

  return {
    ...ensured,
    tracks: nextTracks,
    selectedTrackId: nextSelectedTrackId || ensured.selectedTrackId,
    segments: nextSegments,
  };
}

export function selectProjectSegment(
  project: ProjectState,
  segmentId: string
): ProjectState {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments!;
  const target = segments.find((s) => s.id === segmentId);
  if (!target) return ensured;

  return {
    ...ensured,
    activeSegmentId: target.id,
    bars: target.bars,
    tracks: applySegmentPatternsToTracks(ensured.tracks, target),
  };
}

export function setActiveSegmentBars(
  project: ProjectState,
  bars: BarsCount
): ProjectState {
  const ensured = ensureProjectSegments(project);
  const activeId = ensured.activeSegmentId!;
  return {
    ...ensured,
    bars,
    segments: ensured.segments!.map((seg) =>
      seg.id === activeId ? { ...seg, bars } : seg
    ),
  };
}

export function addProjectSegment(
  project: ProjectState,
  afterSegmentId?: string
): { project: ProjectState; newSegmentId: string } {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments!;
  const activeSeg = getActiveSegment(ensured);

  const emptyPatterns: Record<string, SegmentTrackData> = {};
  for (const trk of ensured.tracks) {
    emptyPatterns[trk.id] = {
      notes: [],
      drumPattern: createEmptyDrumPattern(64),
    };
  }

  let nextNum = segments.length + 1;
  const existingNames = new Set(segments.map((s) => s.name));
  while (existingNames.has(`Segment ${nextNum}`)) {
    nextNum++;
  }

  const newSegment: ProjectSegment = {
    id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Segment ${nextNum}`,
    bars: activeSeg.bars,
    trackPatterns: emptyPatterns,
  };

  const insertAfterIdx = afterSegmentId
    ? segments.findIndex((s) => s.id === afterSegmentId)
    : segments.length - 1;
  const insertAt = insertAfterIdx >= 0 ? insertAfterIdx + 1 : segments.length;

  const nextSegments = [
    ...segments.slice(0, insertAt),
    newSegment,
    ...segments.slice(insertAt),
  ];

  return {
    newSegmentId: newSegment.id,
    project: {
      ...ensured,
      segments: nextSegments,
      activeSegmentId: newSegment.id,
      bars: newSegment.bars,
      tracks: applySegmentPatternsToTracks(ensured.tracks, newSegment),
    },
  };
}

export function createSegmentClipboard(segment: ProjectSegment): SegmentClipboard {
  const clonedPatterns: Record<string, SegmentTrackData> = {};
  for (const [trackId, data] of Object.entries(segment.trackPatterns)) {
    clonedPatterns[trackId] = cloneSegmentTrackData(data, false);
  }
  return {
    sourceSegmentName: segment.name,
    bars: segment.bars,
    trackPatterns: clonedPatterns,
  };
}

export function pasteSegmentCopy(
  project: ProjectState,
  clipboard: SegmentClipboard,
  afterSegmentId?: string
): { project: ProjectState; newSegmentId: string } {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments!;

  const clonedPatterns: Record<string, SegmentTrackData> = {};
  for (const trk of ensured.tracks) {
    clonedPatterns[trk.id] = cloneSegmentTrackData(
      clipboard.trackPatterns[trk.id],
      true
    );
  }

  const baseName = `${clipboard.sourceSegmentName} Copy`;
  let candidateName = baseName;
  let suffix = 2;
  const existingNames = new Set(segments.map((s) => s.name));
  while (existingNames.has(candidateName)) {
    candidateName = `${baseName} ${suffix}`;
    suffix++;
  }

  const newSegment: ProjectSegment = {
    id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: candidateName,
    bars: clipboard.bars,
    trackPatterns: clonedPatterns,
  };

  const insertAfterIdx = afterSegmentId
    ? segments.findIndex((s) => s.id === afterSegmentId)
    : segments.length - 1;
  const insertAt = insertAfterIdx >= 0 ? insertAfterIdx + 1 : segments.length;

  const nextSegments = [
    ...segments.slice(0, insertAt),
    newSegment,
    ...segments.slice(insertAt),
  ];

  return {
    newSegmentId: newSegment.id,
    project: {
      ...ensured,
      segments: nextSegments,
      activeSegmentId: newSegment.id,
      bars: newSegment.bars,
      tracks: applySegmentPatternsToTracks(ensured.tracks, newSegment),
    },
  };
}

export function reorderProjectSegments(
  project: ProjectState,
  fromIndex: number,
  toIndex: number
): ProjectState {
  const ensured = ensureProjectSegments(project);
  const segments = [...ensured.segments!];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= segments.length ||
    toIndex >= segments.length ||
    fromIndex === toIndex
  ) {
    return ensured;
  }

  const [moved] = segments.splice(fromIndex, 1);
  segments.splice(toIndex, 0, moved);

  return {
    ...ensured,
    segments,
  };
}

export function renameProjectSegment(
  project: ProjectState,
  segmentId: string,
  name: string
): ProjectState {
  const ensured = ensureProjectSegments(project);
  return {
    ...ensured,
    segments: ensured.segments!.map((seg) =>
      seg.id === segmentId ? { ...seg, name } : seg
    ),
  };
}

export function deleteProjectSegment(
  project: ProjectState,
  segmentId: string
): ProjectState {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments!;
  if (segments.length <= 1) return ensured;

  const idx = segments.findIndex((s) => s.id === segmentId);
  if (idx === -1) return ensured;

  const nextSegments = segments.filter((s) => s.id !== segmentId);
  const nextActive =
    ensured.activeSegmentId === segmentId
      ? nextSegments[Math.min(idx, nextSegments.length - 1)]
      : nextSegments.find((s) => s.id === ensured.activeSegmentId) ||
        nextSegments[0];

  return {
    ...ensured,
    segments: nextSegments,
    activeSegmentId: nextActive.id,
    bars: nextActive.bars,
    tracks: applySegmentPatternsToTracks(ensured.tracks, nextActive),
  };
}

export interface SongTimelineEntry {
  segmentIndex: number;
  segment: ProjectSegment;
  globalStartStep: number;
  stepCount: number;
}

export function buildSongTimeline(project: ProjectState): {
  entries: SongTimelineEntry[];
  totalSteps: number;
  totalBars: number;
} {
  const segments = getProjectSegments(project);
  const entries: SongTimelineEntry[] = [];
  let cursor = 0;
  let totalBars = 0;

  segments.forEach((segment, segmentIndex) => {
    const bars = clampBarsCount(segment.bars, 2);
    const stepCount = bars * 16;
    entries.push({
      segmentIndex,
      segment,
      globalStartStep: cursor,
      stepCount,
    });
    cursor += stepCount;
    totalBars += bars;
  });

  return { entries, totalSteps: cursor, totalBars };
}
