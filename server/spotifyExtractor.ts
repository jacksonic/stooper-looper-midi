import { GoogleGenAI, Type } from '@google/genai';

export interface ExtractedDrumHit {
  pad: 'kick' | 'snare' | 'closedHat' | 'openHat' | 'clap' | 'tomLow' | 'rim' | 'crash';
  step: number;
  velocity: number;
}

export interface ExtractedMidiNote {
  midi: number;
  step: number;
  durationSteps: number;
  velocity: number;
}

export interface ExtractedSegmentData {
  name: string;
  bars: 1 | 2 | 3 | 4;
  drums: ExtractedDrumHit[];
  bassNotes: ExtractedMidiNote[];
  chordNotes: ExtractedMidiNote[];
  leadNotes: ExtractedMidiNote[];
}

export type ExtractedScaleMode =
  | 'major'
  | 'minor'
  | 'dorian'
  | 'mixolydian'
  | 'harmonicMinor'
  | 'pentatonicMajor'
  | 'pentatonicMinor';

export interface SpotifyExtractionPayload {
  spotifyTrackId: string;
  spotifyUrl: string;
  songTitle: string;
  artist: string;
  coverUrl: string | null;
  hasAudioPreview: boolean;
  bpm: number;
  rootNote: number;
  scaleMode: ExtractedScaleMode;
  swing: number;
  drumKit: '808' | '909' | 'lofi' | 'electro';
  bassPreset: 'sub-bass' | 'acid-saw' | 'analog-poly';
  chordsPreset: 'warm-pad' | 'analog-poly' | 'fm-bell';
  leadPreset: 'pluck-lead' | 'analog-poly' | 'fm-bell' | 'acid-saw';
  analysisSummary: string;
  sources: Array<{ title: string; uri: string }>;
  segments: ExtractedSegmentData[];
}

interface SpotifyTrackMetadata {
  trackId: string;
  canonicalUrl: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  previewUrl: string | null;
}

const VALID_PADS = new Set([
  'kick',
  'snare',
  'closedHat',
  'openHat',
  'clap',
  'tomLow',
  'rim',
  'crash',
]);

const VALID_SCALES = new Set<ExtractedScaleMode>([
  'major',
  'minor',
  'dorian',
  'mixolydian',
  'harmonicMinor',
  'pentatonicMajor',
  'pentatonicMinor',
]);

const VALID_DRUM_KITS = new Set(['808', '909', 'lofi', 'electro']);
const VALID_BASS_PRESETS = new Set(['sub-bass', 'acid-saw', 'analog-poly']);
const VALID_CHORD_PRESETS = new Set(['warm-pad', 'analog-poly', 'fm-bell']);
const VALID_LEAD_PRESETS = new Set(['pluck-lead', 'analog-poly', 'fm-bell', 'acid-saw']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractSpotifyTrackIdFromUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:track:([A-Za-z0-9]{10,32})$/i);
  if (uriMatch) return uriMatch[1];

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith('spotify.com') && host !== 'spotify.link' && host !== 'spoti.fi') {
      return null;
    }
    const trackMatch = parsed.pathname.match(/\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{10,32})/i);
    if (trackMatch) return trackMatch[1];
  } catch {
    return null;
  }

  return null;
}

async function resolveSpotifyTrackId(rawInput: string): Promise<string> {
  const direct = extractSpotifyTrackIdFromUrl(rawInput);
  if (direct) return direct;

  const trimmed = rawInput.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'Please enter a valid Spotify track URL (for example, https://open.spotify.com/track/...).'
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'spotify.link' || host === 'spoti.fi') {
    const resp = await fetch(trimmed, {
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; StooperLooper/1.0)',
      },
    });
    const resolvedId = extractSpotifyTrackIdFromUrl(resp.url);
    if (resolvedId) return resolvedId;
  }

  throw new Error(
    'Could not find a Spotify track ID in that link. Please paste a direct Spotify track link (open.spotify.com/track/...).'
  );
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function findNestedPreviewUrl(node: unknown, depth = 0): string | null {
  if (!node || depth > 8) return null;
  if (typeof node === 'string') {
    if (node.startsWith('https://p.scdn.co/mp3-preview/')) return node;
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findNestedPreviewUrl(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    if (typeof obj.audioPreview === 'object' && obj.audioPreview !== null) {
      const preview = (obj.audioPreview as Record<string, unknown>).url;
      if (typeof preview === 'string' && preview.startsWith('http')) {
        return preview;
      }
    }
    for (const value of Object.values(obj)) {
      const hit = findNestedPreviewUrl(value, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

async function fetchSpotifyMetadata(trackId: string): Promise<SpotifyTrackMetadata> {
  const canonicalUrl = `https://open.spotify.com/track/${trackId}`;
  let title = '';
  let artist = '';
  let coverUrl: string | null = null;
  let previewUrl: string | null = null;

  // 1. Public Spotify oEmbed
  try {
    const oembedRes = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`,
      {
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; StooperLooper/1.0)',
        },
      }
    );
    if (oembedRes.ok) {
      const oembed = (await oembedRes.json()) as {
        title?: string;
        thumbnail_url?: string;
      };
      if (oembed.title) title = decodeHtmlEntities(oembed.title.trim());
      if (oembed.thumbnail_url) coverUrl = oembed.thumbnail_url;
    }
  } catch {
    // Non-fatal; proceed to embed/web page + search grounding
  }

  // 2. Public Spotify Embed HTML (contains artist subtitle and sometimes audioPreview MP3 URL)
  try {
    const embedRes = await fetch(`https://open.spotify.com/embed/track/${trackId}`, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    });
    if (embedRes.ok) {
      const html = await embedRes.text();
      const nextDataMatch = html.match(
        /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
      );
      if (nextDataMatch?.[1]) {
        try {
          const nextData = JSON.parse(nextDataMatch[1]) as Record<string, unknown>;
          const entity = (
            nextData?.props as Record<string, unknown> | undefined
          )?.pageProps as Record<string, unknown> | undefined;
          const state = entity?.state as Record<string, unknown> | undefined;
          const dataObj = state?.data as Record<string, unknown> | undefined;
          const trackEntity = dataObj?.entity as Record<string, unknown> | undefined;

          if (trackEntity) {
            if (!title && typeof trackEntity.name === 'string') {
              title = trackEntity.name;
            }
            if (!title && typeof trackEntity.title === 'string') {
              title = trackEntity.title;
            }
            if (typeof trackEntity.subtitle === 'string' && trackEntity.subtitle.trim()) {
              artist = trackEntity.subtitle.trim();
            } else if (Array.isArray(trackEntity.artists)) {
              const names = trackEntity.artists
                .map((a) => (typeof a === 'object' && a !== null ? (a as { name?: string }).name : ''))
                .filter(Boolean);
              if (names.length > 0) artist = names.join(', ');
            }
          }
          previewUrl = findNestedPreviewUrl(nextData);
        } catch {
          // Ignore malformed JSON inside script tag
        }
      }

      if (!previewUrl) {
        const previewRegex = html.match(/https:\/\/p\.scdn\.co\/mp3-preview\/[A-Za-z0-9_-]+(?:\?[^"'\s<]*)?/);
        if (previewRegex?.[0]) {
          previewUrl = previewRegex[0];
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // 3. Fallback OpenGraph tags on track page if artist or title still missing
  if (!title || !artist) {
    try {
      const pageRes = await fetch(canonicalUrl, {
        signal: AbortSignal.timeout(6000),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      });
      if (pageRes.ok) {
        const html = await pageRes.text();
        const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/i)?.[1];
        const ogDesc = html.match(/<meta property="og:description" content="([^"]+)"/i)?.[1];
        const ogImage = html.match(/<meta property="og:image" content="([^"]+)"/i)?.[1];
        if (!title && ogTitle) {
          title = decodeHtmlEntities(ogTitle.trim());
        }
        if (!artist && ogDesc) {
          const decoded = decodeHtmlEntities(ogDesc);
          // Spotify og:description format is often "Artist · Song · Year"
          const firstPart = decoded.split('·')[0]?.trim();
          if (firstPart && !firstPart.toLowerCase().includes('listen to')) {
            artist = firstPart;
          }
        }
        if (!coverUrl && ogImage) {
          coverUrl = ogImage;
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return {
    trackId,
    canonicalUrl,
    title: title || `Spotify Track ${trackId}`,
    artist: artist || 'Unknown Artist',
    coverUrl,
    previewUrl,
  };
}

async function fetchPreviewAudioBase64(previewUrl: string | null): Promise<string | null> {
  if (!previewUrl) return null;
  try {
    const res = await fetch(previewUrl, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 8 * 1024 * 1024) {
      return null;
    }
    return Buffer.from(arrayBuf).toString('base64');
  } catch {
    return null;
  }
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('403')) {
    return new Error(
      'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new Error(
      'Gemini API rate limit or quota reached. Please retry in a moment or check your key quota in Settings > Secrets.'
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new Error(`Gemini model error: ${raw}`);
  }
  return err instanceof Error ? err : new Error(raw);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampBars(val: unknown, fallback: 1 | 2 | 3 | 4): 1 | 2 | 3 | 4 {
  const n = Math.round(Number(val));
  if (n === 1 || n === 2 || n === 3 || n === 4) return n;
  return fallback;
}

export async function extractSpotifySongToFourTracks(options: {
  spotifyUrl: string;
  segmentBars?: number;
  segmentsCount?: number | 'auto';
}): Promise<SpotifyExtractionPayload> {
  const trackId = await resolveSpotifyTrackId(options.spotifyUrl);
  const requestedBars = clampBars(options.segmentBars, 4);
  const isAutoSections = options.segmentsCount === 'auto';
  const requestedSegments = isAutoSections
    ? null
    : Math.max(1, Math.round(Number(options.segmentsCount) || 2));

  const meta = await fetchSpotifyMetadata(trackId);
  const previewBase64 = await fetchPreviewAudioBase64(meta.previewUrl);

  const ai = getGeminiClient();

  try {
    // Stage 1: Identify exact track musical attributes & full section structure
    const stage1Prompt = [
      `Analyze the Spotify track identified below so we can recreate a faithful 4-track MIDI/drum arrangement (Drums, Bass, Chords, Lead).`,
      `Spotify URL: ${meta.canonicalUrl}`,
      `Track ID: ${meta.trackId}`,
      `Parsed Title: ${meta.title}`,
      `Parsed Artist: ${meta.artist}`,
      previewBase64
        ? `An audio preview clip from Spotify is attached—listen carefully to its tempo, groove, drum hits, bassline rhythm, chord voicings, and lead melody.`
        : `Use Google Search to confirm the exact song title, artist, BPM, musical key/mode, full song structure/sections, chord progression, bassline groove, drum beat pattern, and main melodic hook/lead.`,
      ``,
      `Respond with a detailed musical analysis covering:`,
      `1. Exact Song Title and Artist`,
      `2. Exact BPM and Swing/Groove feel`,
      `3. Musical Key and Scale Mode`,
      `4. Full Song Section Structure in chronological order (e.g., Intro, Verse 1, Pre-Chorus, Chorus 1, Verse 2, Chorus 2, Bridge, Final Chorus, Outro)${requestedSegments ? ` — adapt or map cleanly into ${requestedSegments} distinct ordered section(s)` : ''}`,
      `5. Drum kit character (808, 909, lofi, or electro) and exact kick/snare/hi-hat/clap groove across sections`,
      `6. Chord progression per section (with chord symbols and beat timing)`,
      `7. Bassline notes and rhythm per section`,
      `8. Lead melody / vocal hook / riff pitches and rhythm per section`,
    ].join('\n');

    const stage1Parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (previewBase64) {
      stage1Parts.push({
        inlineData: {
          mimeType: 'audio/mpeg',
          data: previewBase64,
        },
      });
    }
    stage1Parts.push({ text: stage1Prompt });

    const stage1Response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: stage1Parts },
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const musicalAnalysisText = (stage1Response.text || '').trim();
    if (!musicalAnalysisText) {
      throw new Error('AI could not analyze the Spotify track. Please check the link and try again.');
    }

    const groundingChunks = stage1Response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources: Array<{ title: string; uri: string }> = [];
    const seenUris = new Set<string>();
    for (const chunk of groundingChunks) {
      const web = (chunk as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri && !seenUris.has(web.uri)) {
        seenUris.add(web.uri);
        sources.push({
          title: web.title || web.uri,
          uri: web.uri,
        });
      }
    }

    const totalStepsPerSegment = requestedBars * 16;
    const noteArraySchema = {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          midi: { type: Type.INTEGER, description: 'MIDI note number (28..96)' },
          step: { type: Type.INTEGER, description: `16th-note step index (0..${totalStepsPerSegment - 1})` },
          durationSteps: { type: Type.INTEGER, description: 'Duration in 16th-note steps (1..16)' },
          velocity: { type: Type.INTEGER, description: 'MIDI velocity (40..127)' },
        },
        required: ['midi', 'step', 'durationSteps', 'velocity'],
      },
    };

    const segmentObjectSchema = {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        bars: { type: Type.INTEGER },
        drums: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              pad: { type: Type.STRING },
              step: { type: Type.INTEGER },
              velocity: { type: Type.INTEGER },
            },
            required: ['pad', 'step', 'velocity'],
          },
        },
        bassNotes: noteArraySchema,
        chordNotes: noteArraySchema,
        leadNotes: noteArraySchema,
      },
      required: ['name', 'bars', 'drums', 'bassNotes', 'chordNotes', 'leadNotes'],
    };

    const sanitizeSegment = (segRaw: unknown, idx: number, fallbackName?: string): ExtractedSegmentData => {
      const seg = (segRaw || {}) as Record<string, unknown>;
      const segBars = clampBars(seg.bars, requestedBars);
      const maxSteps = segBars * 16;

      const sanitizeNotes = (input: unknown, minMidi: number, maxMidi: number): ExtractedMidiNote[] => {
        if (!Array.isArray(input)) return [];
        const out: ExtractedMidiNote[] = [];
        const seen = new Set<string>();
        for (const item of input) {
          const n = (item || {}) as Record<string, unknown>;
          const step = clampInt(n.step, 0, maxSteps - 1, 0);
          const midi = clampInt(n.midi, minMidi, maxMidi, 60);
          const key = `${step}:${midi}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const maxDur = Math.max(1, maxSteps - step);
          out.push({
            midi,
            step,
            durationSteps: clampInt(n.durationSteps, 1, Math.min(16, maxDur), 2),
            velocity: clampInt(n.velocity, 35, 127, 92),
          });
        }
        return out.sort((a, b) => a.step - b.step || a.midi - b.midi);
      };

      const rawDrums = Array.isArray(seg.drums) ? seg.drums : [];
      const drums: ExtractedDrumHit[] = [];
      const seenDrums = new Set<string>();
      for (const dRaw of rawDrums) {
        const d = (dRaw || {}) as Record<string, unknown>;
        const pad = String(d.pad || '');
        if (!VALID_PADS.has(pad)) continue;
        const step = clampInt(d.step, 0, maxSteps - 1, 0);
        const key = `${pad}:${step}`;
        if (seenDrums.has(key)) continue;
        seenDrums.add(key);
        drums.push({
          pad: pad as ExtractedDrumHit['pad'],
          step,
          velocity: clampInt(d.velocity, 35, 127, 100),
        });
      }

      return {
        name:
          typeof seg.name === 'string' && seg.name.trim()
            ? seg.name.trim().slice(0, 32)
            : fallbackName || (idx === 0 ? 'Main Groove' : `Section ${idx + 1}`),
        bars: segBars,
        drums,
        bassNotes: sanitizeNotes(seg.bassNotes, 24, 62),
        chordNotes: sanitizeNotes(seg.chordNotes, 44, 84),
        leadNotes: sanitizeNotes(seg.leadNotes, 48, 96),
      };
    };

    const BATCH_SIZE = 4;
    const firstBatchTarget = isAutoSections
      ? undefined
      : Math.min(BATCH_SIZE, requestedSegments!);

    // Stage 2 (Initial call): Song-level metadata + full planned section names + first batch of segments
    const stage2Prompt = [
      `Convert this song analysis into a playable multi-segment 4-track MIDI and drum pattern arrangement for a 16th-note step sequencer DAW.`,
      ``,
      `Song Context:`,
      `- Spotify Title: ${meta.title}`,
      `- Spotify Artist: ${meta.artist}`,
      `- Musical Analysis:\n${musicalAnalysisText}`,
      ``,
      `Strict Sequencer Format Rules:`,
      isAutoSections
        ? `- Plan the complete ordered list of song sections in "plannedSectionNames" covering the entire song structure (for example: Intro, Verse 1, Pre-Chorus, Chorus 1, Verse 2, Pre-Chorus 2, Chorus 2, Bridge, Final Chorus, Outro). Include as many sections as the song naturally has.`
        : `- Plan exactly ${requestedSegments} ordered section name(s) in "plannedSectionNames" covering the song (for example Intro, Verse 1, Chorus, Bridge, etc. up to ${requestedSegments} sections).`,
      isAutoSections
        ? `- In "segments", transcribe the first ${BATCH_SIZE} sections from "plannedSectionNames" (or all of them if fewer than ${BATCH_SIZE}).`
        : `- In "segments", transcribe the first ${firstBatchTarget} section(s) from "plannedSectionNames" in exact order.`,
      `- Each segment has bars=${requestedBars}, meaning 16th-note step indices MUST be in range 0..${totalStepsPerSegment - 1}.`,
      `  - Bar 1 = steps 0..15 (beat1=0, beat2=4, beat3=8, beat4=12)`,
      requestedBars >= 2 ? `  - Bar 2 = steps 16..31 (beat1=16, beat2=20, beat3=24, beat4=28)` : '',
      requestedBars >= 3 ? `  - Bar 3 = steps 32..47` : '',
      requestedBars >= 4 ? `  - Bar 4 = steps 48..63` : '',
      `- rootNote: 0=C, 1=C#, 2=D, 3=D#, 4=E, 5=F, 6=F#, 7=G, 8=G#, 9=A, 10=A#, 11=B.`,
      `- scaleMode must be one of: major, minor, dorian, mixolydian, harmonicMinor, pentatonicMajor, pentatonicMinor.`,
      `- Track 1 (drums): Use kick, snare, closedHat, openHat, clap, tomLow, rim, crash. Populate realistic, tight rhythmic patterns matching each section's energy (sparse in intro/verse, full in chorus/drop).`,
      `- Track 2 (bassNotes): Monophonic bassline in MIDI range 31..55 following the chord roots and song groove across all ${requestedBars} bars.`,
      `- Track 3 (chordNotes): Polyphonic chord voicings (3 to 4 simultaneous MIDI notes per chord change, MIDI range 48..74) spanning all ${requestedBars} bars.`,
      `- Track 4 (leadNotes): Recognizable melodic hook / synth riff / vocal melody transcription in MIDI range 60..86 spanning all ${requestedBars} bars.`,
      `- Velocity should be dynamic (between 65 and 122).`,
    ]
      .filter(Boolean)
      .join('\n');

    const stage2Parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (previewBase64) {
      stage2Parts.push({
        inlineData: {
          mimeType: 'audio/mpeg',
          data: previewBase64,
        },
      });
    }
    stage2Parts.push({ text: stage2Prompt });

    const stage2Response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts: stage2Parts },
      config: {
        systemInstruction:
          'You are an expert music producer and MIDI transcriber. Always return clean, musically accurate, in-key 4-track patterns (drums, bass, chords, lead) aligned to a 16th-note step grid.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            songTitle: { type: Type.STRING },
            artist: { type: Type.STRING },
            bpm: { type: Type.INTEGER },
            rootNote: { type: Type.INTEGER },
            scaleMode: { type: Type.STRING },
            swing: { type: Type.NUMBER },
            drumKit: { type: Type.STRING },
            bassPreset: { type: Type.STRING },
            chordsPreset: { type: Type.STRING },
            leadPreset: { type: Type.STRING },
            analysisSummary: { type: Type.STRING },
            plannedSectionNames: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            segments: {
              type: Type.ARRAY,
              items: segmentObjectSchema,
            },
          },
          required: [
            'songTitle',
            'artist',
            'bpm',
            'rootNote',
            'scaleMode',
            'swing',
            'drumKit',
            'bassPreset',
            'chordsPreset',
            'leadPreset',
            'analysisSummary',
            'plannedSectionNames',
            'segments',
          ],
        },
      },
    });

    const rawJson = (stage2Response.text || '').trim();
    if (!rawJson) {
      throw new Error('AI returned an empty arrangement response.');
    }

    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const rawFirstSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
    if (rawFirstSegments.length === 0) {
      throw new Error('AI did not produce any musical segments for this track.');
    }

    const rawPlanned = Array.isArray(parsed.plannedSectionNames)
      ? parsed.plannedSectionNames
          .map((s) => (typeof s === 'string' ? s.trim().slice(0, 32) : ''))
          .filter(Boolean)
      : [];

    const targetTotalSections = isAutoSections
      ? Math.max(rawPlanned.length, rawFirstSegments.length)
      : requestedSegments!;

    const sectionPlan: string[] = [];
    for (let i = 0; i < targetTotalSections; i++) {
      if (rawPlanned[i]) {
        sectionPlan.push(rawPlanned[i]);
      } else {
        const segObj = rawFirstSegments[i] as Record<string, unknown> | undefined;
        const segName =
          typeof segObj?.name === 'string' && segObj.name.trim()
            ? segObj.name.trim().slice(0, 32)
            : `Section ${i + 1}`;
        sectionPlan.push(segName);
      }
    }

    const scaleRaw = String(parsed.scaleMode || 'minor') as ExtractedScaleMode;
    const drumKitRaw = String(parsed.drumKit || '808');
    const bassPresetRaw = String(parsed.bassPreset || 'sub-bass');
    const chordsPresetRaw = String(parsed.chordsPreset || 'warm-pad');
    const leadPresetRaw = String(parsed.leadPreset || 'pluck-lead');

    const resolvedBpm = clampInt(parsed.bpm, 40, 240, 120);
    const resolvedRoot = clampInt(parsed.rootNote, 0, 11, 0);
    const resolvedScale = VALID_SCALES.has(scaleRaw) ? scaleRaw : 'minor';
    const resolvedSongTitle =
      typeof parsed.songTitle === 'string' && parsed.songTitle.trim()
        ? parsed.songTitle.trim()
        : meta.title;
    const resolvedArtist =
      typeof parsed.artist === 'string' && parsed.artist.trim()
        ? parsed.artist.trim()
        : meta.artist;

    const initialCount = isAutoSections
      ? rawFirstSegments.length
      : Math.min(rawFirstSegments.length, targetTotalSections);

    const sanitizedSegments: ExtractedSegmentData[] = rawFirstSegments
      .slice(0, initialCount)
      .map((segRaw, idx) => sanitizeSegment(segRaw, idx, sectionPlan[idx]));

    // Generate any remaining sections in batches of BATCH_SIZE so arbitrarily large section counts succeed cleanly
    let offset = sanitizedSegments.length;
    while (offset < targetTotalSections) {
      const batchNames = sectionPlan.slice(offset, offset + BATCH_SIZE);
      const batchPrompt = [
        `Continue transcribing the next ${batchNames.length} section(s) of "${resolvedSongTitle}" by ${resolvedArtist} for the 16th-note step sequencer.`,
        ``,
        `Consistent Musical Parameters:`,
        `- BPM: ${resolvedBpm}`,
        `- rootNote: ${resolvedRoot}, scaleMode: ${resolvedScale}`,
        `- Each segment MUST have bars=${requestedBars} (step indices 0..${totalStepsPerSegment - 1}).`,
        `- Song Analysis Context:\n${musicalAnalysisText}`,
        `- Full Section Plan: ${sectionPlan.join(' -> ')}`,
        `- Sections already generated: ${sanitizedSegments.map((s) => s.name).join(', ')}`,
        `- Generate EXACTLY these ${batchNames.length} next section(s) in order: ${batchNames.map((n, i) => `${offset + i + 1}. "${n}"`).join(', ')}.`,
        `- Give each section distinct musical variation (e.g. dynamics, drum fills, melody/bass evolution, bridge chord changes, or outro sparse texture) appropriate to its section name.`,
      ].join('\n');

      const batchParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (previewBase64) {
        batchParts.push({
          inlineData: {
            mimeType: 'audio/mpeg',
            data: previewBase64,
          },
        });
      }
      batchParts.push({ text: batchPrompt });

      const batchResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts: batchParts },
        config: {
          systemInstruction:
            'You are an expert music producer and MIDI transcriber. Always return clean, musically accurate, in-key 4-track patterns (drums, bass, chords, lead) aligned to a 16th-note step grid.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              segments: {
                type: Type.ARRAY,
                items: segmentObjectSchema,
              },
            },
            required: ['segments'],
          },
        },
      });

      const batchJson = (batchResponse.text || '').trim();
      if (!batchJson) break;
      const batchParsed = JSON.parse(batchJson) as { segments?: unknown[] };
      const batchRaw = Array.isArray(batchParsed.segments) ? batchParsed.segments : [];
      if (batchRaw.length === 0) break;

      const takeCount = Math.min(batchRaw.length, batchNames.length);
      for (let i = 0; i < takeCount; i++) {
        sanitizedSegments.push(
          sanitizeSegment(batchRaw[i], offset + i, batchNames[i])
        );
      }
      offset = sanitizedSegments.length;
    }

    return {
      spotifyTrackId: meta.trackId,
      spotifyUrl: meta.canonicalUrl,
      songTitle: resolvedSongTitle,
      artist: resolvedArtist,
      coverUrl: meta.coverUrl,
      hasAudioPreview: Boolean(previewBase64),
      bpm: resolvedBpm,
      rootNote: resolvedRoot,
      scaleMode: resolvedScale,
      swing: Math.max(0, Math.min(0.4, Number(parsed.swing) || 0)),
      drumKit: (VALID_DRUM_KITS.has(drumKitRaw) ? drumKitRaw : '808') as SpotifyExtractionPayload['drumKit'],
      bassPreset: (VALID_BASS_PRESETS.has(bassPresetRaw)
        ? bassPresetRaw
        : 'sub-bass') as SpotifyExtractionPayload['bassPreset'],
      chordsPreset: (VALID_CHORD_PRESETS.has(chordsPresetRaw)
        ? chordsPresetRaw
        : 'warm-pad') as SpotifyExtractionPayload['chordsPreset'],
      leadPreset: (VALID_LEAD_PRESETS.has(leadPresetRaw)
        ? leadPresetRaw
        : 'pluck-lead') as SpotifyExtractionPayload['leadPreset'],
      analysisSummary:
        typeof parsed.analysisSummary === 'string' && parsed.analysisSummary.trim()
          ? parsed.analysisSummary.trim()
          : 'Extracted drums, bass, chords, and lead arrangement.',
      sources: sources.slice(0, 5),
      segments: sanitizedSegments,
    };
  } catch (err) {
    throw formatGeminiError(err);
  }
}
