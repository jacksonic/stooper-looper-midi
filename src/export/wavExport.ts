import {
  createAudioBusGraph,
  triggerDrumHit,
  triggerSynthNoteTimed,
} from '../audio/synthEngine';
import { DRUM_PADS } from '../data/presets';
import { ProjectState } from '../types/music';
import { buildSongTimeline } from '../utils/segments';

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function exportProjectToWavBlob(
  project: ProjectState,
  loopCount = 2
): Promise<Blob> {
  const sampleRate = 44100;
  const secondsPer16th = 60 / project.bpm / 4;
  const { entries, totalSteps: totalStepsPerLoop } = buildSongTimeline(project);
  const loopDurationSec = totalStepsPerLoop * secondsPer16th;
  const tailSeconds = 1.6;
  const totalSeconds = loopDurationSec * loopCount + tailSeconds;
  const totalFrames = Math.ceil(totalSeconds * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const graph = createAudioBusGraph(offlineCtx);

  const anySolo = project.tracks.some((t) => t.solo);

  for (let loopIdx = 0; loopIdx < loopCount; loopIdx++) {
    const loopStartSec = loopIdx * loopDurationSec;

    for (const entry of entries) {
      for (const track of project.tracks) {
        const audible = anySolo ? track.solo : !track.muted;
        if (!audible) continue;

        if (track.type === 'drums') {
          const segPattern =
            entry.segment.trackPatterns[track.id]?.drumPattern || track.drumPattern;
          for (const pad of DRUM_PADS) {
            if (track.drumPadMutes[pad.id]) continue;
            const steps = segPattern[pad.id] || [];
            const padVol = track.drumPadVolumes[pad.id] ?? 0.8;
            for (let step = 0; step < entry.stepCount; step++) {
              const vel = steps[step] || 0;
              if (vel > 0) {
                const globalStep = entry.globalStartStep + step;
                const swingOffset =
                  step % 2 === 1 ? project.swing * secondsPer16th : 0;
                const when =
                  loopStartSec + globalStep * secondsPer16th + swingOffset + 0.01;
                triggerDrumHit(
                  graph,
                  pad.id,
                  vel,
                  when,
                  track.drumKit,
                  track.volume,
                  padVol
                );
              }
            }
          }
        } else {
          const segNotes =
            entry.segment.trackPatterns[track.id]?.notes || track.notes;
          for (const note of segNotes) {
            if (note.step >= entry.stepCount) continue;
            const globalStep = entry.globalStartStep + note.step;
            const swingOffset =
              note.step % 2 === 1 ? project.swing * secondsPer16th : 0;
            const when =
              loopStartSec + globalStep * secondsPer16th + swingOffset + 0.01;
            const durSec =
              Math.max(1, note.durationSteps) * secondsPer16th * 0.94;
            triggerSynthNoteTimed(
              graph,
              note.midi,
              note.velocity,
              when,
              durSec,
              track.synth,
              track.volume,
              track.pan
            );
          }
        }
      }
    }
  }

  const rendered = await offlineCtx.startRendering();
  return encodeWavFromAudioBuffer(rendered);
}
