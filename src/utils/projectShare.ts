import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  createDefaultDrumMutes,
  createDefaultDrumVolumes,
  createEmptyDrumPattern,
  DEFAULT_ARP_CONFIG,
  SYNTH_PRESETS,
  TRACK_COLORS,
} from '../data/presets';
import {
  ArpConfig,
  BarsCount,
  DrumKitId,
  DrumPadId,
  DrumPattern,
  NoteEvent,
  ProjectSegment,
  ProjectState,
  ScaleMode,
  SegmentTrackData,
  SynthParams,
  SynthPresetId,
  Track,
} from '../types/music';
import { clampBarsCount, ensureProjectSegments } from './segments';

const QUERY_PARAM_KEYS = ['project', 'data', 'p'] as const;
const PUBLIC_SHARE_ORIGIN = 'https://jacksonic.github.io/stooper-looper-midi/';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

type NoteTuple = [number, number, number, number]; // [midi, step, durationSteps, velocity]
type SparseDrumMap = Partial<Record<DrumPadId, number[]>>; // flat [step, vel, step, vel, ...]

interface CompactV2Track {
  n: string; // name
  y: 0 | 1; // 0=synth, 1=drums
  c: number | string; // color index or hex
  v?: number; // volume
  p?: number; // pan
  m?: 1; // muted
  o?: 1; // solo
  a?: 1; // armed
  sp?: SynthPresetId; // synth presetId
  sd?: Partial<SynthParams>; // synth diffs
  ar?: Partial<ArpConfig>; // arp diffs
  dk?: DrumKitId; // drumKit
  dv?: Partial<Record<DrumPadId, number>>; // drumPadVolumes diffs
  dm?: Partial<Record<DrumPadId, boolean>>; // drumPadMutes diffs
}

interface CompactV2Segment {
  n: string; // name
  r: BarsCount; // bars
  p: Record<string, NoteTuple[] | SparseDrumMap>; // trackIndex -> data
}

interface CompactV2Project {
  v: 2;
  n: string; // name
  b: number; // bpm
  w?: number; // swing
  r: BarsCount; // bars
  k: number; // rootNote
  s: ScaleMode; // scaleMode
  st?: number; // selectedTrack index
  as?: number; // activeSegment index
  ps?: 1; // playbackScope === 'song'
  t: CompactV2Track[];
  g: CompactV2Segment[];
}

export interface ShareUrlWithCompressionStats {
  url: string;
  rawJsonBytes: number;
  v2JsonBytes: number;
  zipBytes: number;
  savingsPercent: number;
  encoding: 'base64url-zip' | 'base32-zip';
}

function bytesToUrlSafeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64ToBytes(encoded: string): Uint8Array | null {
  try {
    const trimmed = encoded.trim();
    if (!trimmed) return null;

    let normalized = trimmed
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .replace(/ /g, '+');
    const padLen = normalized.length % 4;
    if (padLen === 2) normalized += '==';
    else if (padLen === 3) normalized += '=';
    else if (padLen === 1) return null;

    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function bytesToBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32ToBytes(encoded: string): Uint8Array | null {
  const clean = encoded.trim().toUpperCase().replace(/=+$/g, '');
  if (!clean || !/^[A-Z2-7]+$/.test(clean)) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function isZipBytes(bytes: Uint8Array | null): boolean {
  return Boolean(
    bytes &&
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x4b &&
      bytes[2] === 0x03 &&
      bytes[3] === 0x04
  );
}

function isGzipBytes(bytes: Uint8Array | null): boolean {
  return Boolean(
    bytes && bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
  );
}

function decodeEncodedParamBytes(encoded: string): Uint8Array | null {
  const b32 = base32ToBytes(encoded);
  if (b32 && isZipBytes(b32)) return b32;
  const b64 = base64ToBytes(encoded);
  if (b64) return b64;
  return b32;
}

function roundNum(n: number, digits = 3): number {
  const f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

function packNotes(notes: NoteEvent[]): NoteTuple[] {
  return notes.map((n) => [
    Math.round(n.midi),
    Math.round(n.step),
    Math.round(n.durationSteps),
    Math.round(n.velocity),
  ]);
}

function unpackNotes(tuples: unknown, prefix: string): NoteEvent[] {
  if (!Array.isArray(tuples)) return [];
  const out: NoteEvent[] = [];
  tuples.forEach((item, idx) => {
    if (Array.isArray(item) && item.length >= 3) {
      const midi = Math.max(21, Math.min(108, Number(item[0]) || 60));
      const step = Math.max(0, Math.min(63, Number(item[1]) || 0));
      const durationSteps = Math.max(1, Math.min(64, Number(item[2]) || 1));
      const velocity = Math.max(1, Math.min(127, Number(item[3] ?? 96) || 96));
      out.push({
        id: `${prefix}-${idx}-${step}-${midi}`,
        midi,
        step,
        durationSteps,
        velocity,
      });
    } else if (item && typeof item === 'object') {
      const obj = item as NoteEvent;
      if (typeof obj.midi === 'number' && typeof obj.step === 'number') {
        out.push({
          id: typeof obj.id === 'string' ? obj.id : `${prefix}-${idx}`,
          midi: obj.midi,
          step: obj.step,
          durationSteps: obj.durationSteps || 1,
          velocity: obj.velocity || 96,
        });
      }
    }
  });
  return out;
}

function packSparseDrumPattern(pattern: DrumPattern): SparseDrumMap {
  const out: SparseDrumMap = {};
  for (const [padId, arr] of Object.entries(pattern) as Array<
    [DrumPadId, number[]]
  >) {
    const pairs: number[] = [];
    for (let i = 0; i < arr.length; i++) {
      const vel = Math.round(arr[i] || 0);
      if (vel > 0) {
        pairs.push(i, vel);
      }
    }
    if (pairs.length > 0) {
      out[padId] = pairs;
    }
  }
  return out;
}

function unpackSparseDrumPattern(raw: unknown): DrumPattern {
  const full = createEmptyDrumPattern(64);
  if (!raw || typeof raw !== 'object') return full;
  for (const padId of Object.keys(full) as DrumPadId[]) {
    const src = (raw as Record<string, unknown>)[padId];
    if (!Array.isArray(src)) continue;
    for (let i = 0; i + 1 < src.length; i += 2) {
      const step = Math.round(Number(src[i]) || 0);
      const vel = Math.max(0, Math.min(127, Math.round(Number(src[i + 1]) || 0)));
      if (step >= 0 && step < 64 && vel > 0) {
        full[padId][step] = vel;
      }
    }
  }
  return full;
}

function packProjectV2(project: ProjectState): CompactV2Project {
  const ensured = ensureProjectSegments(project);
  const segments = ensured.segments || [];
  const defaultVolumes = createDefaultDrumVolumes();
  const defaultMutes = createDefaultDrumMutes();

  const tracks: CompactV2Track[] = ensured.tracks.map((t) => {
    const colorIdx = TRACK_COLORS.indexOf(t.color);
    const base: CompactV2Track = {
      n: t.name,
      y: t.type === 'drums' ? 1 : 0,
      c: colorIdx >= 0 ? colorIdx : t.color,
      ...(Math.abs(t.volume - (t.type === 'drums' ? 0.85 : 0.78)) > 0.005
        ? { v: roundNum(t.volume, 2) }
        : {}),
      ...(Math.abs(t.pan) > 0.005 ? { p: roundNum(t.pan, 2) } : {}),
      ...(t.muted ? { m: 1 as const } : {}),
      ...(t.solo ? { o: 1 as const } : {}),
      ...(t.armed ? { a: 1 as const } : {}),
    };

    if (t.type === 'synth') {
      const presetId: SynthPresetId =
        t.synth.presetId in SYNTH_PRESETS ? t.synth.presetId : 'analog-poly';
      const presetParams = SYNTH_PRESETS[presetId].params;
      const synthDiff: Partial<SynthParams> = {};
      for (const key of Object.keys(presetParams) as Array<keyof SynthParams>) {
        if (key === 'presetId') continue;
        if (t.synth[key] !== presetParams[key]) {
          (synthDiff as Record<string, unknown>)[key] =
            typeof t.synth[key] === 'number'
              ? roundNum(t.synth[key] as number, 3)
              : t.synth[key];
        }
      }
      const arpDiff: Partial<ArpConfig> = {};
      for (const key of Object.keys(DEFAULT_ARP_CONFIG) as Array<
        keyof ArpConfig
      >) {
        if (t.arp[key] !== DEFAULT_ARP_CONFIG[key]) {
          (arpDiff as Record<string, unknown>)[key] = t.arp[key];
        }
      }
      return {
        ...base,
        sp: presetId,
        ...(Object.keys(synthDiff).length > 0 ? { sd: synthDiff } : {}),
        ...(Object.keys(arpDiff).length > 0 ? { ar: arpDiff } : {}),
      };
    }

    const volDiff: Partial<Record<DrumPadId, number>> = {};
    for (const padId of Object.keys(defaultVolumes) as DrumPadId[]) {
      if (Math.abs((t.drumPadVolumes[padId] ?? defaultVolumes[padId]) - defaultVolumes[padId]) > 0.005) {
        volDiff[padId] = roundNum(t.drumPadVolumes[padId], 2);
      }
    }
    const muteDiff: Partial<Record<DrumPadId, boolean>> = {};
    for (const padId of Object.keys(defaultMutes) as DrumPadId[]) {
      if (Boolean(t.drumPadMutes[padId]) !== defaultMutes[padId]) {
        muteDiff[padId] = Boolean(t.drumPadMutes[padId]);
      }
    }

    return {
      ...base,
      dk: t.drumKit,
      ...(Object.keys(volDiff).length > 0 ? { dv: volDiff } : {}),
      ...(Object.keys(muteDiff).length > 0 ? { dm: muteDiff } : {}),
    };
  });

  const packedSegments: CompactV2Segment[] = segments.map((seg) => {
    const p: Record<string, NoteTuple[] | SparseDrumMap> = {};
    ensured.tracks.forEach((trk, idx) => {
      const data = seg.trackPatterns[trk.id];
      if (!data) return;
      if (trk.type === 'synth') {
        if (data.notes.length > 0) {
          p[String(idx)] = packNotes(data.notes);
        }
      } else {
        const sparse = packSparseDrumPattern(data.drumPattern);
        if (Object.keys(sparse).length > 0) {
          p[String(idx)] = sparse;
        }
      }
    });
    return {
      n: seg.name,
      r: seg.bars,
      p,
    };
  });

  const selectedTrackIdx = Math.max(
    0,
    ensured.tracks.findIndex((t) => t.id === ensured.selectedTrackId)
  );
  const activeSegIdx = Math.max(
    0,
    segments.findIndex((s) => s.id === ensured.activeSegmentId)
  );

  return {
    v: 2,
    n: ensured.name,
    b: Math.round(ensured.bpm),
    ...(ensured.swing > 0 ? { w: roundNum(ensured.swing, 3) } : {}),
    r: ensured.bars,
    k: ensured.rootNote,
    s: ensured.scaleMode,
    ...(selectedTrackIdx > 0 ? { st: selectedTrackIdx } : {}),
    ...(activeSegIdx > 0 ? { as: activeSegIdx } : {}),
    ...(ensured.playbackScope === 'song' ? { ps: 1 as const } : {}),
    t: tracks,
    g: packedSegments,
  };
}

function hydrateV2Project(raw: CompactV2Project): ProjectState | null {
  if (!Array.isArray(raw.t) || raw.t.length === 0) return null;

  const defaultVolumes = createDefaultDrumVolumes();
  const defaultMutes = createDefaultDrumMutes();

  const tracks: Track[] = raw.t.map((ct, idx) => {
    const isDrums = ct.y === 1;
    const color =
      typeof ct.c === 'number'
        ? TRACK_COLORS[ct.c % TRACK_COLORS.length]
        : typeof ct.c === 'string'
          ? ct.c
          : TRACK_COLORS[idx % TRACK_COLORS.length];

    const presetId: SynthPresetId =
      ct.sp && ct.sp in SYNTH_PRESETS ? ct.sp : 'analog-poly';
    const baseSynth = SYNTH_PRESETS[presetId].params;

    return {
      id: `trk-sh-${idx + 1}`,
      name: typeof ct.n === 'string' ? ct.n : `Track ${idx + 1}`,
      type: isDrums ? 'drums' : 'synth',
      color,
      volume: typeof ct.v === 'number' ? ct.v : isDrums ? 0.85 : 0.78,
      pan: typeof ct.p === 'number' ? ct.p : 0,
      muted: ct.m === 1,
      solo: ct.o === 1,
      armed: ct.a === 1,
      synth: {
        ...baseSynth,
        ...(ct.sd || {}),
        presetId,
      },
      arp: {
        ...DEFAULT_ARP_CONFIG,
        ...(ct.ar || {}),
      },
      notes: [],
      drumKit: ct.dk || '808',
      drumPattern: createEmptyDrumPattern(64),
      drumPadVolumes: {
        ...defaultVolumes,
        ...(ct.dv || {}),
      },
      drumPadMutes: {
        ...defaultMutes,
        ...(ct.dm || {}),
      },
    };
  });

  const rawSegments = Array.isArray(raw.g) ? raw.g : [];
  const segments: ProjectSegment[] = rawSegments.map((cs, segIdx) => {
    const trackPatterns: Record<string, SegmentTrackData> = {};
    tracks.forEach((trk, trkIdx) => {
      const rawData = cs.p?.[String(trkIdx)];
      if (trk.type === 'synth') {
        trackPatterns[trk.id] = {
          notes: unpackNotes(rawData, `s${segIdx}t${trkIdx}`),
          drumPattern: createEmptyDrumPattern(64),
        };
      } else {
        trackPatterns[trk.id] = {
          notes: [],
          drumPattern: unpackSparseDrumPattern(rawData),
        };
      }
    });

    return {
      id: `seg-sh-${segIdx + 1}`,
      name: typeof cs.n === 'string' && cs.n.trim() ? cs.n : `Segment ${segIdx + 1}`,
      bars: clampBarsCount(cs.r, clampBarsCount(raw.r, 2)),
      trackPatterns,
    };
  });

  const selectedIdx =
    typeof raw.st === 'number' && raw.st >= 0 && raw.st < tracks.length
      ? raw.st
      : 0;
  const activeSegIdx =
    typeof raw.as === 'number' && raw.as >= 0 && raw.as < segments.length
      ? raw.as
      : 0;

  return ensureProjectSegments({
    version: 1,
    name: typeof raw.n === 'string' && raw.n.trim() ? raw.n : 'Shared Session',
    bpm: Math.max(40, Math.min(240, Math.round(Number(raw.b) || 120))),
    swing: Math.max(0, Math.min(0.5, Number(raw.w) || 0)),
    bars: clampBarsCount(raw.r, 2),
    rootNote: Math.max(0, Math.min(11, Math.round(Number(raw.k) || 0))),
    scaleMode: raw.s || 'major',
    tracks,
    selectedTrackId: tracks[selectedIdx].id,
    segments: segments.length > 0 ? segments : undefined,
    activeSegmentId: segments[activeSegIdx]?.id,
    playbackScope: raw.ps === 1 ? 'song' : 'segment',
  });
}

function hydrateDrumPattern(
  rawPattern: Partial<DrumPattern> | undefined
): DrumPattern {
  const full = createEmptyDrumPattern(64);
  if (!rawPattern || typeof rawPattern !== 'object') return full;

  for (const padId of Object.keys(full) as DrumPadId[]) {
    const src = rawPattern[padId];
    if (Array.isArray(src)) {
      for (let i = 0; i < Math.min(64, src.length); i++) {
        const val = Number(src[i]) || 0;
        full[padId][i] = Math.max(0, Math.min(127, val));
      }
    }
  }
  return full;
}

function hydrateProjectState(raw: unknown): ProjectState | null {
  if (!raw || typeof raw !== 'object') return null;
  if ((raw as Partial<CompactV2Project>).v === 2 && Array.isArray((raw as Partial<CompactV2Project>).t)) {
    return hydrateV2Project(raw as CompactV2Project);
  }

  const parsed = raw as Partial<ProjectState>;
  if (!Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
    return null;
  }

  const validTracks = parsed.tracks.every(
    (t) =>
      t &&
      typeof t === 'object' &&
      typeof t.id === 'string' &&
      (t.type === 'synth' || t.type === 'drums')
  );
  if (!validTracks) return null;

  const tracks: Track[] = parsed.tracks.map((rawTrk) => ({
    id: rawTrk.id,
    name: typeof rawTrk.name === 'string' ? rawTrk.name : 'Track',
    type: rawTrk.type,
    color: typeof rawTrk.color === 'string' ? rawTrk.color : '#F59E0B',
    volume: typeof rawTrk.volume === 'number' ? rawTrk.volume : 0.8,
    pan: typeof rawTrk.pan === 'number' ? rawTrk.pan : 0,
    muted: Boolean(rawTrk.muted),
    solo: Boolean(rawTrk.solo),
    armed: Boolean(rawTrk.armed),
    synth: rawTrk.synth
      ? { ...SYNTH_PRESETS['analog-poly'].params, ...rawTrk.synth }
      : { ...SYNTH_PRESETS['analog-poly'].params },
    arp: rawTrk.arp ? { ...DEFAULT_ARP_CONFIG, ...rawTrk.arp } : { ...DEFAULT_ARP_CONFIG },
    notes: Array.isArray(rawTrk.notes) ? rawTrk.notes : [],
    drumKit: rawTrk.drumKit || '808',
    drumPattern: hydrateDrumPattern(rawTrk.drumPattern),
    drumPadVolumes: rawTrk.drumPadVolumes
      ? { ...createDefaultDrumVolumes(), ...rawTrk.drumPadVolumes }
      : createDefaultDrumVolumes(),
    drumPadMutes: rawTrk.drumPadMutes
      ? { ...createDefaultDrumMutes(), ...rawTrk.drumPadMutes }
      : createDefaultDrumMutes(),
  }));

  const bars: BarsCount = clampBarsCount(parsed.bars, 2);

  const bpm =
    typeof parsed.bpm === 'number' && Number.isFinite(parsed.bpm)
      ? Math.max(40, Math.min(240, Math.round(parsed.bpm)))
      : 120;

  const swing =
    typeof parsed.swing === 'number' && Number.isFinite(parsed.swing)
      ? Math.max(0, Math.min(0.5, parsed.swing))
      : 0;

  const rootNote =
    typeof parsed.rootNote === 'number' && Number.isInteger(parsed.rootNote)
      ? ((parsed.rootNote % 12) + 12) % 12
      : 0;

  const hasSelected = tracks.some((t) => t.id === parsed.selectedTrackId);

  return ensureProjectSegments({
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name
        : 'Shared Session',
    bpm,
    swing,
    bars,
    rootNote,
    scaleMode: parsed.scaleMode || 'major',
    tracks,
    selectedTrackId: hasSelected ? (parsed.selectedTrackId as string) : tracks[0].id,
    segments: Array.isArray(parsed.segments) ? parsed.segments : undefined,
    activeSegmentId:
      typeof parsed.activeSegmentId === 'string'
        ? parsed.activeSegmentId
        : undefined,
    playbackScope: parsed.playbackScope === 'song' ? 'song' : 'segment',
  });
}

function zipCompressProjectV2(project: ProjectState): {
  zipBytes: Uint8Array;
  rawJsonBytes: number;
  v2JsonBytes: number;
} {
  const rawJsonBytes = strToU8(JSON.stringify(project)).length;
  const v2Json = JSON.stringify(packProjectV2(project));
  const v2U8 = strToU8(v2Json);
  const zipBytes = zipSync(
    { 'p.json': v2U8 },
    { level: 9, mem: 8 }
  );
  return {
    zipBytes,
    rawJsonBytes,
    v2JsonBytes: v2U8.length,
  };
}

export function encodeProjectToBase64(project: ProjectState): string {
  const { zipBytes } = zipCompressProjectV2(project);
  return bytesToUrlSafeBase64(zipBytes);
}

export function encodeProjectToZipQrPayload(project: ProjectState): {
  encoded: string;
  encoding: 'base64url-zip' | 'base32-zip';
  rawJsonBytes: number;
  v2JsonBytes: number;
  zipBytes: number;
  savingsPercent: number;
} {
  const { zipBytes, rawJsonBytes, v2JsonBytes } = zipCompressProjectV2(project);
  // Base32 triggers QR Alphanumeric mode (up to ~4,296 chars vs ~2,953 for Base64url Byte mode),
  // allowing ~2,630+ ZIP bytes inside a single QR code; Base64url keeps shorter URLs for smaller sessions.
  const useBase32 = zipBytes.length > 1800;
  const encoded = useBase32
    ? bytesToBase32(zipBytes)
    : bytesToUrlSafeBase64(zipBytes);
  const savingsPercent =
    rawJsonBytes > 0
      ? Math.max(0, Math.round((1 - zipBytes.length / rawJsonBytes) * 100))
      : 0;

  return {
    encoded,
    encoding: useBase32 ? 'base32-zip' : 'base64url-zip',
    rawJsonBytes,
    v2JsonBytes,
    zipBytes: zipBytes.length,
    savingsPercent,
  };
}

export async function encodeProjectToBase64Async(
  project: ProjectState
): Promise<string> {
  return encodeProjectToZipQrPayload(project).encoded;
}

function unzipProjectJson(zipBytes: Uint8Array): ProjectState | null {
  try {
    const entries = unzipSync(zipBytes);
    const jsonEntry =
      entries['p.json'] ||
      entries['project.json'] ||
      Object.entries(entries).find(([name]) => name.toLowerCase().endsWith('.json'))?.[1] ||
      Object.values(entries)[0];
    if (!jsonEntry) return null;
    const jsonStr = strFromU8(jsonEntry);
    const parsed = JSON.parse(jsonStr) as unknown;
    return hydrateProjectState(parsed);
  } catch {
    return null;
  }
}

export function decodeProjectFromBase64(encoded: string): ProjectState | null {
  try {
    const bytes = decodeEncodedParamBytes(encoded);
    if (!bytes || bytes.length === 0) return null;

    if (isZipBytes(bytes)) {
      return unzipProjectJson(bytes);
    }

    // Legacy gzip-compressed payloads require async DecompressionStream
    if (isGzipBytes(bytes)) {
      return null;
    }

    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    return hydrateProjectState(parsed);
  } catch {
    return null;
  }
}

export async function decodeProjectFromBase64Async(
  encoded: string
): Promise<ProjectState | null> {
  try {
    const bytes = decodeEncodedParamBytes(encoded);
    if (!bytes || bytes.length === 0) return null;

    if (isZipBytes(bytes)) {
      return unzipProjectJson(bytes);
    }

    if (isGzipBytes(bytes) && typeof DecompressionStream !== 'undefined') {
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      const stream = new Blob([copy])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'));
      const decompressedBuffer = await new Response(stream).arrayBuffer();
      const json = new TextDecoder().decode(decompressedBuffer);
      const parsed = JSON.parse(json) as unknown;
      return hydrateProjectState(parsed);
    }

    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    return hydrateProjectState(parsed);
  } catch {
    return null;
  }
}

export interface UrlProjectLoadResult {
  project: ProjectState | null;
  hadParam: boolean;
  needsAsyncDecode: boolean;
  rawParam: string | null;
  paramName: string | null;
}

export function getProjectFromUrlQuery(): UrlProjectLoadResult {
  if (typeof window === 'undefined') {
    return {
      project: null,
      hadParam: false,
      needsAsyncDecode: false,
      rawParam: null,
      paramName: null,
    };
  }

  const params = new URLSearchParams(window.location.search);
  for (const key of QUERY_PARAM_KEYS) {
    const raw = params.get(key);
    if (raw !== null && raw.trim() !== '') {
      const bytes = decodeEncodedParamBytes(raw);
      const isLegacyGzip = isGzipBytes(bytes);
      return {
        project: isLegacyGzip ? null : decodeProjectFromBase64(raw),
        hadParam: true,
        needsAsyncDecode: isLegacyGzip,
        rawParam: raw,
        paramName: key,
      };
    }
  }

  return {
    project: null,
    hadParam: false,
    needsAsyncDecode: false,
    rawParam: null,
    paramName: null,
  };
}

export function buildProjectShareUrl(project: ProjectState): string {
  const url = new URL(PUBLIC_SHARE_ORIGIN);
  url.searchParams.set('project', encodeProjectToZipQrPayload(project).encoded);
  return url.toString();
}

export function buildProjectShareQrData(
  project: ProjectState
): ShareUrlWithCompressionStats {
  const packed = encodeProjectToZipQrPayload(project);
  const url = new URL(PUBLIC_SHARE_ORIGIN);
  url.searchParams.set('project', packed.encoded);
  return {
    url: url.toString(),
    rawJsonBytes: packed.rawJsonBytes,
    v2JsonBytes: packed.v2JsonBytes,
    zipBytes: packed.zipBytes,
    savingsPercent: packed.savingsPercent,
    encoding: packed.encoding,
  };
}

export async function buildProjectShareUrlAsync(
  project: ProjectState
): Promise<string> {
  return buildProjectShareQrData(project).url;
}
