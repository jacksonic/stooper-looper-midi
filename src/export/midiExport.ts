import { DRUM_PADS } from '../data/presets';
import { DrumPadId, ProjectState } from '../types/music';
import { buildSongTimeline } from '../utils/segments';

const PPQN = 480;
const TICKS_PER_16TH = PPQN / 4; // 120 ticks per 16th-note step

function writeUint32BE(arr: number[], val: number) {
  arr.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
}

function writeUint16BE(arr: number[], val: number) {
  arr.push((val >>> 8) & 0xff, val & 0xff);
}

function writeVLQ(arr: number[], value: number) {
  let v = Math.max(0, Math.floor(value));
  const bytes = [v & 0x7f];
  v >>>= 7;
  while (v > 0) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  for (let i = bytes.length - 1; i >= 0; i--) {
    arr.push(bytes[i]);
  }
}

function encodeAscii(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    out.push(str.charCodeAt(i) & 0x7f);
  }
  return out;
}

function buildTrackChunk(events: number[]): number[] {
  const chunk: number[] = [];
  chunk.push(...encodeAscii('MTrk'));
  writeUint32BE(chunk, events.length);
  chunk.push(...events);
  return chunk;
}

interface RawMidiEvent {
  tick: number;
  order: number; // 0 = noteOff, 1 = program/meta, 2 = noteOn
  bytes: number[];
}

export function exportProjectToMidiBlob(project: ProjectState): Blob {
  const anySolo = project.tracks.some((t) => t.solo);
  const activeTracks = project.tracks.filter((t) =>
    anySolo ? t.solo : !t.muted
  );
  const tracksToExport = activeTracks.length > 0 ? activeTracks : project.tracks;

  const { entries, totalSteps } = buildSongTimeline(project);
  const numTracks = 1 + tracksToExport.length;

  const bytes: number[] = [];
  // MThd Header: Format 1, numTracks, PPQN
  bytes.push(...encodeAscii('MThd'));
  writeUint32BE(bytes, 6);
  writeUint16BE(bytes, 1);
  writeUint16BE(bytes, numTracks);
  writeUint16BE(bytes, PPQN);

  // Track 0: Conductor / Tempo / Time Signature
  const conductorEvents: number[] = [];
  const nameBytes = encodeAscii(project.name || 'StooperLooper Session');
  writeVLQ(conductorEvents, 0);
  conductorEvents.push(0xff, 0x03, nameBytes.length, ...nameBytes);

  // Set Tempo (microseconds per quarter note)
  const mpqn = Math.round(60_000_000 / Math.max(40, Math.min(240, project.bpm)));
  writeVLQ(conductorEvents, 0);
  conductorEvents.push(
    0xff,
    0x51,
    0x03,
    (mpqn >>> 16) & 0xff,
    (mpqn >>> 8) & 0xff,
    mpqn & 0xff
  );

  // Time Signature 4/4
  writeVLQ(conductorEvents, 0);
  conductorEvents.push(0xff, 0x58, 0x04, 4, 2, 24, 8);

  // End of Track
  writeVLQ(conductorEvents, 0);
  conductorEvents.push(0xff, 0x2f, 0x00);
  bytes.push(...buildTrackChunk(conductorEvents));

  // Track chunks for each instrument track
  let melodicChannel = 0;

  for (const track of tracksToExport) {
    const rawEvents: RawMidiEvent[] = [];
    const trkName = encodeAscii(track.name || 'Track');
    rawEvents.push({
      tick: 0,
      order: 0,
      bytes: [0xff, 0x03, trkName.length, ...trkName],
    });

    if (track.type === 'drums') {
      const drumChannel = 9; // MIDI Ch 10 (0-indexed 9)
      const padGmMap: Record<DrumPadId, number> = {} as Record<DrumPadId, number>;
      for (const pad of DRUM_PADS) {
        padGmMap[pad.id] = pad.gmMidi;
      }

      for (const entry of entries) {
        const segPattern =
          entry.segment.trackPatterns[track.id]?.drumPattern || track.drumPattern;
        for (const pad of DRUM_PADS) {
          if (track.drumPadMutes[pad.id]) continue;
          const steps = segPattern[pad.id] || [];
          const gmNote = padGmMap[pad.id];
          for (let step = 0; step < entry.stepCount; step++) {
            const vel = steps[step] || 0;
            if (vel > 0) {
              const tick = (entry.globalStartStep + step) * TICKS_PER_16TH;
              rawEvents.push({
                tick,
                order: 2,
                bytes: [0x90 | drumChannel, gmNote, Math.max(1, Math.min(127, vel))],
              });
              rawEvents.push({
                tick: tick + Math.floor(TICKS_PER_16TH * 0.8),
                order: 0,
                bytes: [0x80 | drumChannel, gmNote, 0],
              });
            }
          }
        }
      }
    } else {
      const ch = melodicChannel === 9 ? 10 : melodicChannel % 16;
      melodicChannel++;
      if (melodicChannel === 9) melodicChannel++;

      // Program change for general MIDI approximation
      const program =
        track.synth.presetId === 'sub-bass'
          ? 38
          : track.synth.presetId === 'warm-pad'
            ? 89
            : track.synth.presetId === 'fm-bell'
              ? 10
              : track.synth.presetId === 'pluck-lead'
                ? 80
                : 81;
      rawEvents.push({
        tick: 0,
        order: 1,
        bytes: [0xc0 | ch, program],
      });

      for (const entry of entries) {
        const segNotes =
          entry.segment.trackPatterns[track.id]?.notes || track.notes;
        const segEndTick = (entry.globalStartStep + entry.stepCount) * TICKS_PER_16TH;
        for (const note of segNotes) {
          if (note.step >= entry.stepCount) continue;
          const startTick = (entry.globalStartStep + note.step) * TICKS_PER_16TH;
          const endTick = Math.min(
            segEndTick,
            startTick + Math.max(1, note.durationSteps) * TICKS_PER_16TH
          );
          const midi = Math.max(0, Math.min(127, note.midi));
          const vel = Math.max(1, Math.min(127, note.velocity));

          rawEvents.push({
            tick: startTick,
            order: 2,
            bytes: [0x90 | ch, midi, vel],
          });
          rawEvents.push({
            tick: endTick,
            order: 0,
            bytes: [0x80 | ch, midi, 0],
          });
        }
      }
    }

    rawEvents.sort((a, b) => (a.tick !== b.tick ? a.tick - b.tick : a.order - b.order));

    const trackBytes: number[] = [];
    let lastTick = 0;
    for (const ev of rawEvents) {
      const delta = Math.max(0, ev.tick - lastTick);
      writeVLQ(trackBytes, delta);
      trackBytes.push(...ev.bytes);
      lastTick = ev.tick;
    }

    // End of track
    writeVLQ(trackBytes, 0);
    trackBytes.push(0xff, 0x2f, 0x00);

    bytes.push(...buildTrackChunk(trackBytes));
  }

  return new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
}
