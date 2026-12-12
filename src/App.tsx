import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from './audio/synthEngine';
import { ArpeggiatorPanel } from './components/ArpeggiatorPanel';
import { ChordBuilderPanel } from './components/ChordBuilderPanel';
import { DrumMachine } from './components/DrumMachine';
import { MidiDeviceModal } from './components/MidiDeviceModal';
import { MusicScoreDisplay } from './components/MusicScoreDisplay';
import { PianoKeyboard } from './components/PianoKeyboard';
import { SegmentArrangementBar } from './components/SegmentArrangementBar';
import { ShareQrModal } from './components/ShareQrModal';
import { SpotifyImportModal } from './components/SpotifyImportModal';
import { StepSequencer } from './components/StepSequencer';
import { TopTransportBar } from './components/TopTransportBar';
import { TrackRail } from './components/TrackRail';
import {
  createDrumTrack,
  createSynthTrack,
  DRUM_PADS,
  getDemoProjects,
  TRACK_COLORS,
} from './data/presets';
import { exportProjectToMidiBlob } from './export/midiExport';
import { exportProjectToWavBlob } from './export/wavExport';
import { webMidiManager, WebMidiStatus } from './midi/webMidi';
import {
  ArpConfig,
  ArpRate,
  BarClipboard,
  BarsCount,
  DrumPadId,
  MidiActivityLog,
  NoteEvent,
  ProjectState,
  ScaleMode,
  SegmentClipboard,
  Track,
} from './types/music';
import {
  adjustNotesToChord,
  BarChordSegment,
  ChordMatchMode,
  detectChordFromMidiNotes,
  extractBarChordSegments,
  generateArpSequence,
  getDiatonicChords,
  getScaleForChord,
  QWERTY_KEY_MAP,
  SCALE_QWERTY_KEYS,
} from './utils/musicTheory';
import {
  buildProjectShareUrlAsync,
  decodeProjectFromBase64Async,
  getProjectFromUrlQuery,
} from './utils/projectShare';
import {
  addProjectSegment,
  applyActiveSegmentTracks,
  buildSongTimeline,
  createSegmentClipboard,
  deleteProjectSegment,
  ensureProjectSegments,
  getActiveSegment,
  getProjectSegments,
  pasteSegmentCopy,
  renameProjectSegment,
  reorderProjectSegments,
  selectProjectSegment,
  setActiveSegmentBars,
} from './utils/segments';

const STORAGE_KEY = 'loopforge-project-v1';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(name: string): string {
  return (name || 'stooperlooper-session')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'stooperlooper-session';
}

function getArpIntervalMs(bpm: number, rate: ArpRate): number {
  const beatMs = 60000 / bpm;
  switch (rate) {
    case '1/4':
      return beatMs;
    case '1/8':
      return beatMs / 2;
    case '1/16':
      return beatMs / 4;
    case '1/32':
      return beatMs / 8;
    case '1/8T':
      return beatMs / 3;
  }
}

function getArpStepAdvance(rate: ArpRate): number {
  switch (rate) {
    case '1/4':
      return 4;
    case '1/8':
      return 2;
    case '1/16':
      return 1;
    case '1/32':
      return 0.5;
    case '1/8T':
      return 4 / 3;
  }
}

export default function App() {
  const urlLoadResultRef = useRef<ReturnType<typeof getProjectFromUrlQuery> | null>(null);
  if (urlLoadResultRef.current === null) {
    urlLoadResultRef.current = getProjectFromUrlQuery();
  }

  const [project, setProject] = useState<ProjectState>(() => {
    if (urlLoadResultRef.current?.project) {
      return ensureProjectSegments(urlLoadResultRef.current.project);
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ProjectState;
        if (parsed && Array.isArray(parsed.tracks) && parsed.tracks.length > 0) {
          return ensureProjectSegments(parsed);
        }
      }
    } catch {
      // Ignore corrupt localStorage
    }
    return ensureProjectSegments(getDemoProjects().midnight);
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [metronomeEnabled, setMetronomeEnabled] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [activeBar, setActiveBar] = useState(0);
  const [playingSegmentId, setPlayingSegmentId] = useState<string | null>(null);

  // Live Keyboard & Performance State
  const [keyboardMode, setKeyboardMode] = useState<'piano' | 'chordScale'>('piano');
  const [baseOctave, setBaseOctave] = useState(3);
  const [keyboardVelocity, setKeyboardVelocity] = useState(104);
  const [sustainPedal, setSustainPedal] = useState(false);
  const [liveActiveNotes, setLiveActiveNotes] = useState<Set<number>>(new Set());
  const [latchedArpNotes, setLatchedArpNotes] = useState<number[]>([]);
  const [barArpProgression, setBarArpProgression] = useState<BarChordSegment[] | null>(null);

  // Drum Pad Visual Flash
  const [activePadFlash, setActivePadFlash] = useState<Record<DrumPadId, number>>({
    kick: 0,
    snare: 0,
    closedHat: 0,
    openHat: 0,
    clap: 0,
    tomLow: 0,
    rim: 0,
    crash: 0,
  });

  // Hardware Web MIDI State
  const [midiModalOpen, setMidiModalOpen] = useState(false);
  const [midiStatus, setMidiStatus] = useState<WebMidiStatus>({
    supported: webMidiManager.isSupported(),
    connected: false,
    error: null,
    inputs: [],
    outputs: [],
  });
  const [selectedMidiInput, setSelectedMidiInput] = useState<string | 'all'>('all');
  const [selectedMidiOutput, setSelectedMidiOutput] = useState<string | null>(null);
  const [sendMidiOut, setSendMidiOut] = useState(false);
  const [midiChannelFilter, setMidiChannelFilter] = useState<number | 'all'>('all');
  const [midiLogs, setMidiLogs] = useState<MidiActivityLog[]>([]);
  const [midiFlash, setMidiFlash] = useState(false);

  // Export State & Status Notice
  const [isExportingWav, setIsExportingWav] = useState(false);
  const [shareQrModalOpen, setShareQrModalOpen] = useState(false);
  const [spotifyImportOpen, setSpotifyImportOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [barClipboard, setBarClipboard] = useState<BarClipboard | null>(null);
  const [segmentClipboard, setSegmentClipboard] = useState<SegmentClipboard | null>(null);
  const [selectedChord, setSelectedChord] = useState<{
    symbol: string;
    midiNotes: number[];
  }>(() => {
    const initial = getDiatonicChords(project.rootNote, project.scaleMode, 4, true)[0];
    return initial
      ? { symbol: initial.symbol, midiNotes: initial.midiNotes }
      : { symbol: 'Cmaj7', midiNotes: [60, 64, 67, 71] };
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const res = urlLoadResultRef.current;
    if (!res?.hadParam) return;
    if (res.needsAsyncDecode && res.rawParam) {
      let cancelled = false;
      void decodeProjectFromBase64Async(res.rawParam).then((decoded) => {
        if (cancelled) return;
        if (decoded) {
          setProject(ensureProjectSegments(decoded));
          setActiveBar(0);
          showToast(`Loaded "${decoded.name}" from URL`);
        } else {
          showToast(`Invalid base64 project data in "?${res.paramName}=" parameter`);
        }
      });
      return () => {
        cancelled = true;
      };
    }
    if (res.project) {
      showToast(`Loaded "${res.project.name}" from URL`);
    } else {
      showToast(`Invalid base64 project data in "?${res.paramName}=" parameter`);
    }
  }, [showToast]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore quota issues
    }
  }, [project]);

  // Refs for real-time scheduler accuracy without stale closures
  const projectRef = useRef(project);
  projectRef.current = project;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;

  const metronomeRef = useRef(metronomeEnabled);
  metronomeRef.current = metronomeEnabled;

  const sendMidiOutRef = useRef(sendMidiOut);
  sendMidiOutRef.current = sendMidiOut;

  const currentStepRef = useRef(0);
  const displayStepRef = useRef(0);
  const nextNoteTimeRef = useRef(0);
  const lastDrumTriggerTimeRef = useRef<Record<string, number>>({});
  const lastNoteTriggerTimeRef = useRef<Record<number, number>>({});

  const physicallyHeldNotesRef = useRef<Set<number>>(new Set());
  const sustainedNotesRef = useRef<Set<number>>(new Set());
  const arpStepIndexRef = useRef(0);
  const arpVirtualStepRef = useRef(0);
  const arpLastSegIndexRef = useRef(-1);
  const barArpProgressionRef = useRef(barArpProgression);
  barArpProgressionRef.current = barArpProgression;
  const latchedArpNotesRef = useRef(latchedArpNotes);
  latchedArpNotesRef.current = latchedArpNotes;
  const sustainRef = useRef(sustainPedal);
  sustainRef.current = sustainPedal;

  const selectedTrack = useMemo(
    () =>
      project.tracks.find((t) => t.id === project.selectedTrackId) ||
      project.tracks[0],
    [project.tracks, project.selectedTrackId]
  );
  const selectedTrackRef = useRef(selectedTrack);
  selectedTrackRef.current = selectedTrack;

  const firstDrumTrack = useMemo(
    () => project.tracks.find((t) => t.type === 'drums') || null,
    [project.tracks]
  );

  const firstSynthTrack = useMemo(
    () => project.tracks.find((t) => t.type === 'synth') || null,
    [project.tracks]
  );

  const preferFlat = useMemo(
    () => [5, 10, 3, 8, 1].includes(project.rootNote),
    [project.rootNote]
  );

  // Derive current bar/beat chord for Chord Scale keyboard (never driven by liveActiveNotes to avoid mid-hold scale shifts)
  const currentChordForScale = useMemo(() => {
    const anySolo = project.tracks.some((t) => t.solo);
    const melodicTracks = project.tracks.filter(
      (t) => t.type === 'synth' && (anySolo ? t.solo : !t.muted)
    );

    const stepPos = isPlaying ? currentStep : activeBar * 16;
    const barIndex = Math.floor(stepPos / 16);
    const beatInBar = Math.floor((stepPos % 16) / 4);

    if (isPlaying) {
      const atStep: number[] = [];
      for (const trk of melodicTracks) {
        for (const n of trk.notes) {
          if (stepPos >= n.step && stepPos < n.step + n.durationSteps) {
            atStep.push(n.midi);
          }
        }
      }
      if (atStep.length >= 2) {
        return detectChordFromMidiNotes(atStep, preferFlat);
      }
    }

    // Check current beat first, then earlier beats in the same bar for sustained/staccato chord harmony
    for (let b = beatInBar; b >= 0; b--) {
      const beatStart = barIndex * 16 + b * 4;
      const beatEnd = beatStart + 4;
      const onDownbeat: number[] = [];
      const inBeatWindow: number[] = [];

      for (const trk of melodicTracks) {
        for (const n of trk.notes) {
          if (beatStart >= n.step && beatStart < n.step + n.durationSteps) {
            onDownbeat.push(n.midi);
          }
          if (n.step < beatEnd && n.step + n.durationSteps > beatStart) {
            inBeatWindow.push(n.midi);
          }
        }
      }

      const source = onDownbeat.length >= 2 ? onDownbeat : inBeatWindow;
      if (source.length >= 2) {
        return detectChordFromMidiNotes(source, preferFlat);
      }
    }

    // When paused on an empty beat 1, check later beats in activeBar before falling back to selectedChord
    if (!isPlaying) {
      for (let b = 1; b < 4; b++) {
        const beatStart = barIndex * 16 + b * 4;
        const beatEnd = beatStart + 4;
        const inBeatWindow: number[] = [];
        for (const trk of melodicTracks) {
          for (const n of trk.notes) {
            if (n.step < beatEnd && n.step + n.durationSteps > beatStart) {
              inBeatWindow.push(n.midi);
            }
          }
        }
        if (inBeatWindow.length >= 2) {
          return detectChordFromMidiNotes(inBeatWindow, preferFlat);
        }
      }
    }

    if (selectedChord.midiNotes.length > 0) {
      return detectChordFromMidiNotes(selectedChord.midiNotes, preferFlat);
    }
    return null;
  }, [
    project.tracks,
    isPlaying,
    currentStep,
    activeBar,
    preferFlat,
    selectedChord.midiNotes,
  ]);

  const chordScaleInfo = useMemo(
    () =>
      getScaleForChord(
        currentChordForScale,
        project.rootNote,
        project.scaleMode,
        preferFlat
      ),
    [currentChordForScale, project.rootNote, project.scaleMode, preferFlat]
  );

  const scaleMidiNotes = useMemo(
    () => chordScaleInfo.midiNotesForOctaveRange(baseOctave, 15),
    [chordScaleInfo, baseOctave]
  );

  const playingSegmentIdRef = useRef<string | null>(null);

  // Clamp activeBar if bars count shrinks
  useEffect(() => {
    if (activeBar >= project.bars) {
      setActiveBar(Math.max(0, project.bars - 1));
    }
  }, [project.bars, activeBar]);

  const projectSegments = useMemo(() => getProjectSegments(project), [project]);
  const activeSegment = useMemo(() => getActiveSegment(project), [project]);

  const updateTrack = useCallback(
    (trackId: string, updater: (track: Track) => Track) => {
      setProject((prev) => {
        const nextTracks = prev.tracks.map((t) =>
          t.id === trackId ? updater(t) : t
        );
        return applyActiveSegmentTracks(prev, nextTracks);
      });
    },
    []
  );

  const updateTrackInSegment = useCallback(
    (segmentId: string | null, trackId: string, updater: (track: Track) => Track) => {
      setProject((prev) => {
        const ensured = ensureProjectSegments(prev);
        if (!segmentId || segmentId === ensured.activeSegmentId) {
          const nextTracks = ensured.tracks.map((t) =>
            t.id === trackId ? updater(t) : t
          );
          return applyActiveSegmentTracks(ensured, nextTracks);
        }
        const baseTrack = ensured.tracks.find((t) => t.id === trackId);
        if (!baseTrack) return ensured;
        return {
          ...ensured,
          segments: ensured.segments!.map((seg) => {
            if (seg.id !== segmentId) return seg;
            const segPat = seg.trackPatterns[trackId];
            const hydratedTrack: Track = segPat
              ? { ...baseTrack, notes: segPat.notes, drumPattern: segPat.drumPattern }
              : baseTrack;
            const updated = updater(hydratedTrack);
            return {
              ...seg,
              trackPatterns: {
                ...seg.trackPatterns,
                [trackId]: {
                  notes: updated.notes,
                  drumPattern: updated.drumPattern,
                },
              },
            };
          }),
        };
      });
    },
    []
  );

  // Master Lookahead Sequencer Scheduler
  useEffect(() => {
    if (!isPlaying) {
      setPlayingSegmentId(null);
      playingSegmentIdRef.current = null;
      return;
    }

    const ctx = audioEngine.ensureContext();
    const initialProj = projectRef.current;
    if (initialProj.playbackScope === 'song') {
      const timeline = buildSongTimeline(initialProj);
      const activeEntry = timeline.entries.find(
        (e) => e.segment.id === initialProj.activeSegmentId
      );
      currentStepRef.current = activeEntry ? activeEntry.globalStartStep : 0;
      playingSegmentIdRef.current = activeEntry
        ? activeEntry.segment.id
        : timeline.entries[0]?.segment.id || null;
      setPlayingSegmentId(playingSegmentIdRef.current);
    } else {
      currentStepRef.current = 0;
      const activeSeg = getActiveSegment(initialProj);
      playingSegmentIdRef.current = activeSeg.id;
      setPlayingSegmentId(activeSeg.id);
    }

    displayStepRef.current = 0;
    setCurrentStep(0);
    nextNoteTimeRef.current = ctx.currentTime + 0.04;

    const lookaheadMs = 25;
    const scheduleAheadSec = 0.11;

    const scheduleStepForSegment = (
      proj: ProjectState,
      segment: ReturnType<typeof getActiveSegment>,
      localStep: number,
      time: number
    ) => {
      const secondsPer16th = 60 / proj.bpm / 4;
      const anySolo = proj.tracks.some((t) => t.solo);

      if (metronomeRef.current && localStep % 4 === 0) {
        audioEngine.scheduleMetronome(time, localStep % 16 === 0);
      }

      for (const track of proj.tracks) {
        const audible = anySolo ? track.solo : !track.muted;
        if (!audible) continue;

        const segData = segment.trackPatterns[track.id];

        if (track.type === 'drums') {
          const drumPat = segData?.drumPattern || track.drumPattern;
          for (const pad of DRUM_PADS) {
            if (track.drumPadMutes[pad.id]) continue;
            const vel = drumPat[pad.id]?.[localStep] || 0;
            if (vel > 0) {
              const padVol = track.drumPadVolumes[pad.id] ?? 0.8;
              audioEngine.scheduleDrumHit(
                pad.id,
                vel,
                time,
                track.drumKit,
                track.volume,
                padVol
              );
              // Flash pad LED in sync
              const delayMs = Math.max(0, (time - ctx.currentTime) * 1000);
              setTimeout(() => {
                setActivePadFlash((prev) => ({
                  ...prev,
                  [pad.id]: (prev[pad.id] || 0) + 1,
                }));
                setTimeout(() => {
                  setActivePadFlash((prev) => ({
                    ...prev,
                    [pad.id]: Math.max(0, (prev[pad.id] || 1) - 1),
                  }));
                }, 110);
              }, delayMs);
            }
          }
        } else {
          const notes = segData?.notes || track.notes;
          for (const note of notes) {
            if (note.step === localStep) {
              const durSec = Math.max(1, note.durationSteps) * secondsPer16th * 0.94;
              audioEngine.scheduleSynthNote(
                note.midi,
                note.velocity,
                time,
                durSec,
                track.synth,
                track.volume,
                track.pan
              );
              if (sendMidiOutRef.current) {
                const startDelayMs = Math.max(0, (time - ctx.currentTime) * 1000);
                setTimeout(() => {
                  webMidiManager.sendNoteOn(note.midi, note.velocity, 0);
                  setTimeout(
                    () => webMidiManager.sendNoteOff(note.midi, 0),
                    durSec * 1000
                  );
                }, startDelayMs);
              }
            }
          }
        }
      }
    };

    const timer = window.setInterval(() => {
      const proj = projectRef.current;
      const secondsPer16th = 60 / proj.bpm / 4;

      if (proj.playbackScope === 'song') {
        const { entries, totalSteps } = buildSongTimeline(proj);
        if (totalSteps === 0 || entries.length === 0) return;

        while (nextNoteTimeRef.current < ctx.currentTime + scheduleAheadSec) {
          const globalStep = currentStepRef.current % totalSteps;
          const entry =
            entries.find(
              (e) =>
                globalStep >= e.globalStartStep &&
                globalStep < e.globalStartStep + e.stepCount
            ) || entries[0];
          const localStep = globalStep - entry.globalStartStep;
          const swingOffset = localStep % 2 === 1 ? proj.swing * secondsPer16th : 0;
          const scheduledTime = nextNoteTimeRef.current + swingOffset;

          scheduleStepForSegment(proj, entry.segment, localStep, scheduledTime);

          const uiDelayMs = Math.max(0, (scheduledTime - ctx.currentTime) * 1000);
          const capturedLocalStep = localStep;
          const capturedSegId = entry.segment.id;
          setTimeout(() => {
            if (isPlayingRef.current) {
              displayStepRef.current = capturedLocalStep;
              setCurrentStep(capturedLocalStep);
              if (playingSegmentIdRef.current !== capturedSegId) {
                playingSegmentIdRef.current = capturedSegId;
                setPlayingSegmentId(capturedSegId);
                setProject((p) =>
                  p.playbackScope === 'song' && p.activeSegmentId !== capturedSegId
                    ? selectProjectSegment(p, capturedSegId)
                    : p
                );
              }
            }
          }, uiDelayMs);

          nextNoteTimeRef.current += secondsPer16th;
          currentStepRef.current = (globalStep + 1) % totalSteps;
        }
      } else {
        const activeSeg = getActiveSegment(proj);
        const totalSteps = activeSeg.bars * 16;

        while (nextNoteTimeRef.current < ctx.currentTime + scheduleAheadSec) {
          const step = currentStepRef.current % totalSteps;
          const swingOffset = step % 2 === 1 ? proj.swing * secondsPer16th : 0;
          const scheduledTime = nextNoteTimeRef.current + swingOffset;

          scheduleStepForSegment(proj, activeSeg, step, scheduledTime);

          const uiDelayMs = Math.max(0, (scheduledTime - ctx.currentTime) * 1000);
          const capturedStep = step;
          const capturedSegId = activeSeg.id;
          setTimeout(() => {
            if (isPlayingRef.current) {
              displayStepRef.current = capturedStep;
              setCurrentStep(capturedStep);
              if (playingSegmentIdRef.current !== capturedSegId) {
                playingSegmentIdRef.current = capturedSegId;
                setPlayingSegmentId(capturedSegId);
              }
            }
          }, uiDelayMs);

          nextNoteTimeRef.current += secondsPer16th;
          currentStepRef.current = (step + 1) % totalSteps;
        }
      }
    }, lookaheadMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [isPlaying]);

  // Live Arpeggiator Engine
  useEffect(() => {
    const hasProgression =
      barArpProgression !== null && barArpProgression.length > 0;
    if (!selectedTrack || selectedTrack.type !== 'synth' || !selectedTrack.arp.enabled) {
      return;
    }
    if (latchedArpNotes.length === 0 && !hasProgression) {
      arpStepIndexRef.current = 0;
      arpVirtualStepRef.current = 0;
      arpLastSegIndexRef.current = -1;
      return;
    }

    arpVirtualStepRef.current = 0;
    arpLastSegIndexRef.current = -1;

    const intervalMs = getArpIntervalMs(project.bpm, selectedTrack.arp.rate);
    const gateSec = (intervalMs / 1000) * selectedTrack.arp.gate;

    const triggerArpStep = () => {
      const trk = selectedTrackRef.current;
      if (!trk || trk.type !== 'synth' || !trk.arp.enabled) return;

      const prog = barArpProgressionRef.current;
      let activePool = latchedArpNotesRef.current;

      if (prog && prog.length > 0) {
        const barPos = isPlayingRef.current
          ? displayStepRef.current % 16
          : arpVirtualStepRef.current % 16;
        if (!isPlayingRef.current) {
          arpVirtualStepRef.current =
            (arpVirtualStepRef.current + getArpStepAdvance(trk.arp.rate)) % 16;
        }
        const segIdx = prog.findIndex(
          (seg) => barPos >= seg.startLocalStep && barPos < seg.endLocalStep
        );
        if (segIdx === -1) return;
        if (segIdx !== arpLastSegIndexRef.current) {
          arpLastSegIndexRef.current = segIdx;
          arpStepIndexRef.current = 0;
        }
        activePool = prog[segIdx].midiNotes;
      }

      const seq = generateArpSequence(activePool, trk.arp);
      if (seq.length === 0) return;

      let midi: number;
      if (trk.arp.direction === 'random') {
        midi = seq[Math.floor(Math.random() * seq.length)];
      } else {
        midi = seq[arpStepIndexRef.current % seq.length];
        arpStepIndexRef.current = (arpStepIndexRef.current + 1) % seq.length;
      }

      const now = audioEngine.getCurrentTime();
      audioEngine.scheduleSynthNote(
        midi,
        keyboardVelocity,
        now,
        Math.max(0.04, gateSec),
        trk.synth,
        trk.volume,
        trk.pan
      );

      setLiveActiveNotes((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      setTimeout(() => {
        setLiveActiveNotes((prev) => {
          const next = new Set(prev);
          if (!physicallyHeldNotesRef.current.has(midi)) {
            next.delete(midi);
          }
          return next;
        });
      }, Math.max(60, gateSec * 1000));
    };

    triggerArpStep();
    const id = window.setInterval(triggerArpStep, intervalMs);
    return () => window.clearInterval(id);
  }, [
    latchedArpNotes,
    barArpProgression,
    project.bpm,
    selectedTrack?.id,
    selectedTrack?.type,
    selectedTrack?.arp.enabled,
    selectedTrack?.arp.direction,
    selectedTrack?.arp.rate,
    selectedTrack?.arp.octaves,
    selectedTrack?.arp.gate,
    keyboardVelocity,
  ]);

  // Live Note On / Off Handlers (Piano, QWERTY, Chord Builder, Web MIDI)
  const handleNoteOn = useCallback(
    (midi: number, velocity = keyboardVelocity) => {
      const nowMs = performance.now();
      const lastTime = lastNoteTriggerTimeRef.current[midi] || 0;
      if (nowMs - lastTime < 22) return;
      lastNoteTriggerTimeRef.current[midi] = nowMs;

      const targetTrack =
        selectedTrackRef.current?.type === 'synth'
          ? selectedTrackRef.current
          : projectRef.current.tracks.find((t) => t.type === 'synth');
      if (!targetTrack) return;

      // If latching & starting a fresh press after all physical keys released, replace latch list
      if (
        targetTrack.arp.enabled &&
        targetTrack.arp.latch &&
        physicallyHeldNotesRef.current.size === 0
      ) {
        setBarArpProgression(null);
        setLatchedArpNotes([midi]);
      } else {
        setBarArpProgression(null);
        setLatchedArpNotes((prev) =>
          prev.includes(midi) ? prev : [...prev, midi]
        );
      }

      physicallyHeldNotesRef.current.add(midi);
      sustainedNotesRef.current.delete(midi);

      setLiveActiveNotes((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      if (!targetTrack.arp.enabled) {
        audioEngine.startLiveNote(
          `live-${midi}`,
          midi,
          velocity,
          targetTrack.synth,
          targetTrack.volume,
          targetTrack.pan
        );
      }

      if (sendMidiOutRef.current) {
        webMidiManager.sendNoteOn(midi, velocity, 0);
      }

      // Overdub Record into currently sounding quantized loop step (avoids lookahead double-trigger)
      if (isPlayingRef.current && isRecordingRef.current) {
        const recSegId = playingSegmentIdRef.current;
        const recSeg =
          getProjectSegments(projectRef.current).find((s) => s.id === recSegId) ||
          getActiveSegment(projectRef.current);
        const step = displayStepRef.current % (recSeg.bars * 16);
        updateTrackInSegment(recSeg.id, targetTrack.id, (t) => {
          const already = t.notes.some(
            (n) => n.midi === midi && n.step === step
          );
          if (already) return t;
          const note: NoteEvent = {
            id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            midi,
            step,
            durationSteps: 2,
            velocity,
          };
          return { ...t, notes: [...t.notes, note] };
        });
      }
    },
    [keyboardVelocity, updateTrackInSegment]
  );

  const handleNoteOff = useCallback((midi: number) => {
    physicallyHeldNotesRef.current.delete(midi);

    const targetTrack = selectedTrackRef.current;
    const isArpLatch =
      targetTrack?.type === 'synth' &&
      targetTrack.arp.enabled &&
      targetTrack.arp.latch;

    if (!isArpLatch) {
      setLatchedArpNotes((prev) => prev.filter((n) => n !== midi));
    }

    if (sustainRef.current) {
      sustainedNotesRef.current.add(midi);
      return;
    }

    audioEngine.stopLiveNote(`live-${midi}`);
    if (sendMidiOutRef.current) {
      webMidiManager.sendNoteOff(midi, 0);
    }

    setLiveActiveNotes((prev) => {
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const handleToggleSustain = useCallback(() => {
    setSustainPedal((prev) => {
      const next = !prev;
      if (!next) {
        // Release all sustained notes that aren't physically held
        for (const m of sustainedNotesRef.current) {
          if (!physicallyHeldNotesRef.current.has(m)) {
            audioEngine.stopLiveNote(`live-${m}`);
            setLiveActiveNotes((s) => {
              const copy = new Set(s);
              copy.delete(m);
              return copy;
            });
          }
        }
        sustainedNotesRef.current.clear();
      }
      return next;
    });
  }, []);

  // Drum Pad Trigger (with hardware-style debounce & live overdub recording)
  const handleTriggerDrumPad = useCallback(
    (padId: DrumPadId, velocity = 112) => {
      const nowMs = performance.now();
      const lastHit = lastDrumTriggerTimeRef.current[padId] || 0;
      if (nowMs - lastHit < 40) return;
      lastDrumTriggerTimeRef.current[padId] = nowMs;

      const drumTrack =
        selectedTrackRef.current?.type === 'drums'
          ? selectedTrackRef.current
          : projectRef.current.tracks.find((t) => t.type === 'drums');
      if (!drumTrack) return;

      const padVol = drumTrack.drumPadVolumes[padId] ?? 0.85;
      const now = audioEngine.getCurrentTime();
      audioEngine.scheduleDrumHit(
        padId,
        velocity,
        now,
        drumTrack.drumKit,
        drumTrack.volume,
        padVol
      );

      setActivePadFlash((prev) => ({
        ...prev,
        [padId]: (prev[padId] || 0) + 1,
      }));
      setTimeout(() => {
        setActivePadFlash((prev) => ({
          ...prev,
          [padId]: Math.max(0, (prev[padId] || 1) - 1),
        }));
      }, 120);

      if (isPlayingRef.current && isRecordingRef.current) {
        const recSegId = playingSegmentIdRef.current;
        const recSeg =
          getProjectSegments(projectRef.current).find((s) => s.id === recSegId) ||
          getActiveSegment(projectRef.current);
        const step = displayStepRef.current % (recSeg.bars * 16);
        updateTrackInSegment(recSeg.id, drumTrack.id, (t) => {
          const arr = [...(t.drumPattern[padId] || new Array(64).fill(0))];
          arr[step] = velocity;
          return {
            ...t,
            drumPattern: {
              ...t.drumPattern,
              [padId]: arr,
            },
          };
        });
      }
    },
    [updateTrackInSegment]
  );

  // Web MIDI Connection & Listener Setup
  useEffect(() => {
    webMidiManager.setCallbacks(
      (msg) => {
        setMidiFlash(true);
        setTimeout(() => setMidiFlash(false), 120);
        setMidiLogs((prev) => [msg.log, ...prev].slice(0, 30));

        if (msg.type === 'noteOn') {
          handleNoteOn(msg.data1, msg.data2);
        } else if (msg.type === 'noteOff') {
          handleNoteOff(msg.data1);
        } else if (msg.type === 'cc' && msg.data1 === 64) {
          // Sustain pedal CC 64
          const down = msg.data2 >= 64;
          setSustainPedal(down);
          if (!down) {
            for (const m of sustainedNotesRef.current) {
              if (!physicallyHeldNotesRef.current.has(m)) {
                audioEngine.stopLiveNote(`live-${m}`);
              }
            }
            sustainedNotesRef.current.clear();
          }
        }
      },
      (status) => {
        setMidiStatus(status);
      }
    );
    void webMidiManager.connect();
  }, [handleNoteOn, handleNoteOff]);

  const handleCopyBar = useCallback(() => {
    const trk = selectedTrackRef.current;
    if (!trk) return;
    const barStart = activeBar * 16;
    const barEnd = barStart + 16;

    if (trk.type === 'drums') {
      const patternSlice = {} as Record<DrumPadId, number[]>;
      for (const pad of DRUM_PADS) {
        const arr = trk.drumPattern[pad.id] || [];
        patternSlice[pad.id] = Array.from({ length: 16 }, (_, s) => arr[barStart + s] || 0);
      }
      setBarClipboard({
        type: 'drums',
        sourceTrackName: trk.name,
        sourceBar: activeBar,
        patternSlice,
      });
      showToast(`Copied Bar ${activeBar + 1} from ${trk.name}`);
    } else {
      const notes = trk.notes
        .filter((n) => n.step >= barStart && n.step < barEnd)
        .map((n) => ({
          midi: n.midi,
          localStep: n.step - barStart,
          durationSteps: n.durationSteps,
          velocity: n.velocity,
        }));
      setBarClipboard({
        type: 'synth',
        sourceTrackName: trk.name,
        sourceBar: activeBar,
        notes,
      });
      showToast(`Copied ${notes.length} note${notes.length === 1 ? '' : 's'} from ${trk.name} Bar ${activeBar + 1}`);
    }
  }, [activeBar, showToast]);

  const handlePasteBar = useCallback(() => {
    const trk = selectedTrackRef.current;
    if (!trk || !barClipboard) return;

    if (barClipboard.type !== trk.type) {
      showToast(`Cannot paste ${barClipboard.type} bar onto a ${trk.type} track`);
      return;
    }

    const barStart = activeBar * 16;
    const barEnd = barStart + 16;
    const totalSteps = projectRef.current.bars * 16;

    if (barClipboard.type === 'drums') {
      updateTrack(trk.id, (t) => {
        const nextPattern = { ...t.drumPattern };
        for (const pad of DRUM_PADS) {
          const arr = [...(nextPattern[pad.id] || new Array(64).fill(0))];
          const slice = barClipboard.patternSlice[pad.id] || [];
          for (let s = 0; s < 16; s++) {
            arr[barStart + s] = slice[s] || 0;
          }
          nextPattern[pad.id] = arr;
        }
        return { ...t, drumPattern: nextPattern };
      });
      showToast(`Pasted Bar ${barClipboard.sourceBar + 1} into ${trk.name} Bar ${activeBar + 1}`);
    } else {
      const pastedNotes: NoteEvent[] = barClipboard.notes.map((n, idx) => {
        const absStep = barStart + n.localStep;
        return {
          id: `paste-${absStep}-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          midi: n.midi,
          step: absStep,
          durationSteps: Math.max(1, Math.min(n.durationSteps, totalSteps - absStep)),
          velocity: n.velocity,
        };
      });

      updateTrack(trk.id, (t) => ({
        ...t,
        notes: [
          ...t.notes.filter((n) => n.step < barStart || n.step >= barEnd),
          ...pastedNotes,
        ],
      }));
      showToast(`Pasted Bar ${barClipboard.sourceBar + 1} into ${trk.name} Bar ${activeBar + 1}`);
    }
  }, [activeBar, barClipboard, showToast, updateTrack]);

  const baseOctaveRef = useRef(baseOctave);
  baseOctaveRef.current = baseOctave;
  const keyboardModeRef = useRef(keyboardMode);
  keyboardModeRef.current = keyboardMode;
  const scaleMidiNotesRef = useRef(scaleMidiNotes);
  scaleMidiNotesRef.current = scaleMidiNotes;
  const keyboardVelocityRef = useRef(keyboardVelocity);
  keyboardVelocityRef.current = keyboardVelocity;
  const handleNoteOnRef = useRef(handleNoteOn);
  handleNoteOnRef.current = handleNoteOn;
  const handleNoteOffRef = useRef(handleNoteOff);
  handleNoteOffRef.current = handleNoteOff;
  const handleTriggerDrumPadRef = useRef(handleTriggerDrumPad);
  handleTriggerDrumPadRef.current = handleTriggerDrumPad;
  const handleCopyBarRef = useRef(handleCopyBar);
  handleCopyBarRef.current = handleCopyBar;
  const handlePasteBarRef = useRef(handlePasteBar);
  handlePasteBarRef.current = handlePasteBar;

  // Global QWERTY Keyboard Play + Spacebar Transport + 1-8 Drum Pads + Ctrl/Cmd Copy/Paste
  useEffect(() => {
    const heldQwertyCodes = new Map<string, number>();
    const heldDrumCodes = new Set<string>();

    const releaseAllQwerty = () => {
      for (const midi of heldQwertyCodes.values()) {
        handleNoteOffRef.current(midi);
      }
      heldQwertyCodes.clear();
      heldDrumCodes.clear();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.repeat) return;

      const lower = e.key.toLowerCase();

      // Copy / Paste bar shortcuts (Ctrl/Cmd+C, Ctrl/Cmd+V)
      if (e.metaKey || e.ctrlKey) {
        if (lower === 'c') {
          e.preventDefault();
          handleCopyBarRef.current();
          return;
        }
        if (lower === 'v') {
          e.preventDefault();
          handlePasteBarRef.current();
          return;
        }
        return;
      }

      if (e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => {
          if (p) audioEngine.stopAllLiveNotes();
          return !p;
        });
        return;
      }

      // Drum pad triggers 1-8
      const padMatch = DRUM_PADS.find((p) => p.shortcut === e.key);
      if (padMatch) {
        e.preventDefault();
        if (heldDrumCodes.has(e.code)) return;
        heldDrumCodes.add(e.code);
        handleTriggerDrumPadRef.current(padMatch.id, 114);
        return;
      }

      if (keyboardModeRef.current === 'chordScale') {
        const scaleIdx = SCALE_QWERTY_KEYS.indexOf(lower);
        if (scaleIdx !== -1) {
          e.preventDefault();
          if (heldQwertyCodes.has(e.code)) return;
          const midi = scaleMidiNotesRef.current[scaleIdx];
          if (midi !== undefined) {
            heldQwertyCodes.set(e.code, midi);
            handleNoteOnRef.current(midi, keyboardVelocityRef.current);
          }
        }
        return;
      }

      if (lower in QWERTY_KEY_MAP) {
        e.preventDefault();
        if (heldQwertyCodes.has(e.code)) return;
        const midi = (baseOctaveRef.current + 1) * 12 + QWERTY_KEY_MAP[lower];
        heldQwertyCodes.set(e.code, midi);
        handleNoteOnRef.current(midi, keyboardVelocityRef.current);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldDrumCodes.delete(e.code);
      const midi = heldQwertyCodes.get(e.code);
      if (midi !== undefined) {
        heldQwertyCodes.delete(e.code);
        handleNoteOffRef.current(midi);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAllQwerty);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAllQwerty);
    };
  }, []);

  // Project & Track Actions
  const handleAddSynthTrack = () => {
    const count = project.tracks.filter((t) => t.type === 'synth').length + 1;
    const color = TRACK_COLORS[project.tracks.length % TRACK_COLORS.length];
    const newTrack = createSynthTrack(
      `trk-${Date.now()}`,
      `Synth ${count}`,
      color,
      'analog-poly'
    );
    setProject((prev) =>
      applyActiveSegmentTracks(prev, [...prev.tracks, newTrack], newTrack.id)
    );
  };

  const handleAddDrumTrack = () => {
    const count = project.tracks.filter((t) => t.type === 'drums').length + 1;
    const color = TRACK_COLORS[project.tracks.length % TRACK_COLORS.length];
    const newTrack = createDrumTrack(
      `trk-${Date.now()}`,
      count > 1 ? `Drums ${count}` : 'Drums',
      color,
      '909'
    );
    setProject((prev) =>
      applyActiveSegmentTracks(prev, [...prev.tracks, newTrack], newTrack.id)
    );
  };

  const handleDeleteTrack = (trackId: string) => {
    setProject((prev) => {
      if (prev.tracks.length <= 1) return prev;
      const nextTracks = prev.tracks.filter((t) => t.id !== trackId);
      const nextSelected =
        prev.selectedTrackId === trackId
          ? nextTracks[0].id
          : prev.selectedTrackId;
      return applyActiveSegmentTracks(prev, nextTracks, nextSelected);
    });
  };

  // Segment Arrangement Actions
  const handleSelectSegment = (segmentId: string) => {
    setBarArpProgression(null);
    setProject((prev) => selectProjectSegment(prev, segmentId));
    setActiveBar(0);

    if (isPlayingRef.current) {
      if (projectRef.current.playbackScope === 'song') {
        const timeline = buildSongTimeline(projectRef.current);
        const entry = timeline.entries.find((e) => e.segment.id === segmentId);
        if (entry) {
          currentStepRef.current = entry.globalStartStep;
          displayStepRef.current = 0;
          setCurrentStep(0);
          playingSegmentIdRef.current = segmentId;
          setPlayingSegmentId(segmentId);
        }
      } else {
        currentStepRef.current = 0;
        displayStepRef.current = 0;
        setCurrentStep(0);
        playingSegmentIdRef.current = segmentId;
        setPlayingSegmentId(segmentId);
      }
    }
  };

  const handleAddSegment = () => {
    setBarArpProgression(null);
    const { project: nextProj } = addProjectSegment(
      project,
      activeSegment.id
    );
    setProject(nextProj);
    setActiveBar(0);
    if (isPlayingRef.current) {
      currentStepRef.current = 0;
      displayStepRef.current = 0;
      setCurrentStep(0);
    }
    showToast('Added new segment');
  };

  const handleCopySegment = () => {
    const seg = getActiveSegment(project);
    const clip = createSegmentClipboard(seg);
    setSegmentClipboard(clip);
    showToast(`Copied segment "${seg.name}"`);
  };

  const handlePasteSegmentCopy = () => {
    if (!segmentClipboard) return;
    setBarArpProgression(null);
    const { project: nextProj, newSegmentId } = pasteSegmentCopy(
      project,
      segmentClipboard,
      activeSegment.id
    );
    const pasted = nextProj.segments?.find((s) => s.id === newSegmentId);
    setProject(nextProj);
    setActiveBar(0);
    showToast(`Pasted copy "${pasted?.name || 'Segment Copy'}"`);
  };

  const handleReorderSegment = (fromIndex: number, toIndex: number) => {
    setProject((prev) => reorderProjectSegments(prev, fromIndex, toIndex));
  };

  const handleRenameSegment = (segmentId: string, name: string) => {
    setProject((prev) => renameProjectSegment(prev, segmentId, name));
  };

  const handleDeleteSegment = (segmentId: string) => {
    const seg = projectSegments.find((s) => s.id === segmentId);
    setProject((prev) => deleteProjectSegment(prev, segmentId));
    setActiveBar(0);
    if (seg) {
      showToast(`Removed "${seg.name}"`);
    }
  };

  const handleChangeSegmentBars = (bars: BarsCount) => {
    setProject((prev) => setActiveSegmentBars(prev, bars));
  };

  const handleChangePlaybackScope = (playbackScope: 'segment' | 'song') => {
    setProject((prev) => ({ ...prev, playbackScope }));
    if (isPlayingRef.current) {
      if (playbackScope === 'song') {
        const timeline = buildSongTimeline(projectRef.current);
        const entry = timeline.entries.find(
          (e) => e.segment.id === projectRef.current.activeSegmentId
        );
        currentStepRef.current = entry ? entry.globalStartStep : 0;
      } else {
        currentStepRef.current = 0;
      }
      displayStepRef.current = 0;
      setCurrentStep(0);
    }
  };

  const handleStampArpToBar = () => {
    const hasProgression =
      barArpProgression !== null && barArpProgression.length > 0;
    if (
      !selectedTrack ||
      selectedTrack.type !== 'synth' ||
      (latchedArpNotes.length === 0 && !hasProgression)
    ) {
      return;
    }

    const stepInc =
      selectedTrack.arp.rate === '1/4'
        ? 4
        : selectedTrack.arp.rate === '1/8'
          ? 2
          : 1;

    const barStart = activeBar * 16;
    const barEnd = barStart + 16;
    const newNotes: NoteEvent[] = [];

    if (hasProgression && barArpProgression) {
      let lastSegIdx = -1;
      let segStepIdx = 0;

      for (let local = 0; local < 16; local += stepInc) {
        const segIdx = barArpProgression.findIndex(
          (seg) => local >= seg.startLocalStep && local < seg.endLocalStep
        );
        if (segIdx === -1) continue;

        if (segIdx !== lastSegIdx) {
          lastSegIdx = segIdx;
          segStepIdx = 0;
        }

        const seq = generateArpSequence(
          barArpProgression[segIdx].midiNotes,
          selectedTrack.arp
        );
        if (seq.length === 0) continue;

        const midi =
          selectedTrack.arp.direction === 'random'
            ? seq[Math.floor(Math.random() * seq.length)]
            : seq[segStepIdx % seq.length];
        segStepIdx++;

        newNotes.push({
          id: `arp-${barStart + local}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          midi,
          step: barStart + local,
          durationSteps: stepInc,
          velocity: keyboardVelocity,
        });
      }
    } else {
      const seq = generateArpSequence(latchedArpNotes, selectedTrack.arp);
      if (seq.length === 0) return;

      let seqIdx = 0;
      for (let s = barStart; s < barEnd; s += stepInc) {
        const midi =
          selectedTrack.arp.direction === 'random'
            ? seq[Math.floor(Math.random() * seq.length)]
            : seq[seqIdx % seq.length];
        seqIdx++;
        newNotes.push({
          id: `arp-${s}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          midi,
          step: s,
          durationSteps: stepInc,
          velocity: keyboardVelocity,
        });
      }
    }

    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      notes: [
        ...t.notes.filter((n) => n.step < barStart || n.step >= barEnd),
        ...newNotes,
      ],
    }));
    showToast(`Stamped ${newNotes.length} arp notes to Bar ${activeBar + 1}`);
  };

  const handleInsertChord = (
    midiNotes: number[],
    localStep: number,
    durationSteps: number
  ) => {
    if (!selectedTrack || selectedTrack.type !== 'synth') return;
    const absStep = activeBar * 16 + localStep;
    const clampedDur = Math.min(durationSteps, project.bars * 16 - absStep);

    const added: NoteEvent[] = midiNotes.map((midi, idx) => ({
      id: `ch-${absStep}-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      midi,
      step: absStep,
      durationSteps: Math.max(1, clampedDur),
      velocity: 94,
    }));

    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      notes: [
        ...t.notes.filter(
          (n) => !(n.step === absStep && midiNotes.includes(n.midi))
        ),
        ...added,
      ],
    }));

    // Audition briefly
    for (const m of midiNotes) {
      const now = audioEngine.getCurrentTime();
      audioEngine.scheduleSynthNote(
        m,
        92,
        now,
        0.38,
        selectedTrack.synth,
        selectedTrack.volume,
        selectedTrack.pan
      );
    }
    showToast(`Inserted chord into Bar ${activeBar + 1}`);
  };

  const activeSegmentNoteCount = useMemo(() => {
    const maxSteps = activeSegment.bars * 16;
    return project.tracks
      .filter((t) => t.type === 'synth')
      .reduce(
        (sum, t) => sum + t.notes.filter((n) => n.step < maxSteps).length,
        0
      );
  }, [project.tracks, activeSegment.bars]);

  const selectedTrackNoteCount = useMemo(() => {
    if (!selectedTrack || selectedTrack.type !== 'synth') return 0;
    const maxSteps = activeSegment.bars * 16;
    return selectedTrack.notes.filter((n) => n.step < maxSteps).length;
  }, [selectedTrack, activeSegment.bars]);

  const handleAdjustSegmentNotes = ({
    scope,
    mode,
  }: {
    scope: 'segment' | 'track';
    mode: ChordMatchMode;
  }) => {
    if (selectedChord.midiNotes.length === 0) return;

    const currentProj = projectRef.current;
    const curSeg = getActiveSegment(currentProj);
    const maxSteps = curSeg.bars * 16;
    const curSelected =
      currentProj.tracks.find((t) => t.id === currentProj.selectedTrackId) ||
      currentProj.tracks[0];

    let totalChanged = 0;
    let tracksModified = 0;

    const nextTracks = currentProj.tracks.map((trk) => {
      if (trk.type !== 'synth') return trk;
      if (scope === 'track' && curSelected && trk.id !== curSelected.id) {
        return trk;
      }

      const res = adjustNotesToChord(trk.notes, selectedChord.midiNotes, {
        mode,
        projectRoot: currentProj.rootNote,
        projectScale: currentProj.scaleMode,
        preferFlat,
        maxSteps,
      });

      if (res.changedCount > 0) {
        totalChanged += res.changedCount;
        tracksModified++;
        return { ...trk, notes: res.notes };
      }
      return trk;
    });

    if (totalChanged > 0) {
      setBarArpProgression(null);
      setProject((prev) => applyActiveSegmentTracks(prev, nextTracks));
    }

    const auditionTrack =
      curSelected?.type === 'synth' ? curSelected : firstSynthTrack;
    if (!isPlayingRef.current && auditionTrack) {
      const now = audioEngine.getCurrentTime();
      for (const m of selectedChord.midiNotes) {
        audioEngine.scheduleSynthNote(
          m,
          88,
          now,
          0.34,
          auditionTrack.synth,
          auditionTrack.volume,
          auditionTrack.pan
        );
      }
    }

    if (totalChanged === 0) {
      showToast(
        `Notes in "${curSeg.name}" already match ${selectedChord.symbol}`
      );
    } else {
      const modeLabel = mode === 'chordScale' ? 'scale' : 'chord';
      showToast(
        `Adjusted ${totalChanged} note${totalChanged === 1 ? '' : 's'} across ${tracksModified} track${tracksModified === 1 ? '' : 's'} to ${selectedChord.symbol} (${modeLabel})`
      );
    }
  };

  // Exports & Imports
  const handleExportJson = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    triggerDownload(blob, `${sanitizeFilename(project.name)}.stooperlooper.json`);
    showToast('Project JSON downloaded');
  };

  const handleCopyShareLink = async () => {
    try {
      const shareUrl = await buildProjectShareUrlAsync(project);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      showToast('Copied stooper-looper.ai.studio share link to clipboard');
    } catch {
      showToast('Could not copy share link to clipboard');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ProjectState;
      if (!parsed || !Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
        showToast('Invalid StooperLooper JSON file');
        return;
      }
      setIsPlaying(false);
      setBarArpProgression(null);
      setLatchedArpNotes([]);
      setProject(ensureProjectSegments(parsed));
      setActiveBar(0);
      showToast(`Loaded "${parsed.name}"`);
    } catch {
      showToast('Could not parse JSON project file');
    }
  };

  const handleExportMidi = () => {
    const blob = exportProjectToMidiBlob(project);
    triggerDownload(blob, `${sanitizeFilename(project.name)}.mid`);
    showToast('Standard MIDI (.mid) exported');
  };

  const handleExportWav = async () => {
    if (isExportingWav) return;
    setIsExportingWav(true);
    try {
      const segCount = getProjectSegments(project).length;
      const blob = await exportProjectToWavBlob(project, segCount > 1 ? 1 : 2);
      triggerDownload(blob, `${sanitizeFilename(project.name)}.wav`);
      showToast('Stereo WAV audio exported');
    } catch {
      showToast('WAV rendering failed');
    } finally {
      setIsExportingWav(false);
    }
  };

  const handleLoadPreset = (presetKey: string) => {
    const demos = getDemoProjects();
    const chosen = demos[presetKey];
    if (!chosen) return;
    setIsPlaying(false);
    audioEngine.stopAllLiveNotes();
    setBarArpProgression(null);
    setLatchedArpNotes([]);
    setProject(ensureProjectSegments(chosen));
    setActiveBar(0);
    showToast(`Loaded session "${chosen.name}"`);
  };

  const handleLoadSpotifyProject = (
    importedProject: ProjectState,
    startPlaying: boolean
  ) => {
    setIsPlaying(false);
    audioEngine.stopAllLiveNotes();
    setBarArpProgression(null);
    setLatchedArpNotes([]);
    const ensured = ensureProjectSegments(importedProject);
    setProject(ensured);
    setActiveBar(0);
    const tonic = getDiatonicChords(ensured.rootNote, ensured.scaleMode, 4, true)[0];
    if (tonic) {
      setSelectedChord({ symbol: tonic.symbol, midiNotes: tonic.midiNotes });
    }
    showToast(`Extracted 4 tracks for "${ensured.name}"`);
    if (startPlaying) {
      audioEngine.ensureContext();
      setTimeout(() => setIsPlaying(true), 40);
    }
  };

  const handleAuditionNote = (midi: number) => {
    if (!selectedTrack || selectedTrack.type !== 'synth') return;
    const now = audioEngine.getCurrentTime();
    audioEngine.scheduleSynthNote(
      midi,
      keyboardVelocity,
      now,
      0.32,
      selectedTrack.synth,
      selectedTrack.volume,
      selectedTrack.pan
    );
  };

  const handleAuditionChordStart = (notes: number[]) => {
    for (const m of notes) {
      handleNoteOn(m, 94);
    }
  };

  const handleAuditionChordStop = (notes: number[]) => {
    for (const m of notes) {
      handleNoteOff(m);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0E1013] text-zinc-100 lg:overflow-hidden">
      {/* Top Studio Transport & I/O Bar */}
      <TopTransportBar
        project={project}
        isPlaying={isPlaying}
        isRecording={isRecording}
        metronomeEnabled={metronomeEnabled}
        currentStep={currentStep}
        midiConnectedCount={midiStatus.inputs.length}
        midiActivityFlash={midiFlash}
        isExportingWav={isExportingWav}
        onTogglePlay={() => {
          if (isPlaying) {
            setIsPlaying(false);
            audioEngine.stopAllLiveNotes();
          } else {
            audioEngine.ensureContext();
            setIsPlaying(true);
          }
        }}
        onToggleRecord={() => setIsRecording((r) => !r)}
        onToggleMetronome={() => setMetronomeEnabled((m) => !m)}
        onChangeBpm={(bpm) => setProject((p) => ({ ...p, bpm }))}
        onChangeSwing={(swing) => setProject((p) => ({ ...p, swing }))}
        onChangeBars={handleChangeSegmentBars}
        onChangeProjectName={(name) => setProject((p) => ({ ...p, name }))}
        onOpenMidiModal={() => setMidiModalOpen(true)}
        onOpenSpotifyImport={() => setSpotifyImportOpen(true)}
        onLoadPreset={handleLoadPreset}
        onImportJson={handleImportJson}
        onExportJson={handleExportJson}
        onCopyShareLink={() => void handleCopyShareLink()}
        onOpenShareQrModal={() => setShareQrModalOpen(true)}
        onExportMidi={handleExportMidi}
        onExportWav={handleExportWav}
      />

      {/* Multi-Segment Arrangement Strip */}
      <SegmentArrangementBar
        segments={projectSegments}
        activeSegmentId={activeSegment.id}
        playingSegmentId={playingSegmentId}
        isPlaying={isPlaying}
        playbackScope={project.playbackScope || 'segment'}
        segmentClipboard={segmentClipboard}
        onSelectSegment={handleSelectSegment}
        onAddSegment={handleAddSegment}
        onCopySegment={handleCopySegment}
        onPasteSegmentCopy={handlePasteSegmentCopy}
        onReorderSegment={handleReorderSegment}
        onRenameSegment={handleRenameSegment}
        onChangeActiveBars={handleChangeSegmentBars}
        onDeleteSegment={handleDeleteSegment}
        onChangePlaybackScope={handleChangePlaybackScope}
      />

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Rail: Multi-Track Mixer & Instrument Params */}
        <TrackRail
          tracks={project.tracks}
          selectedTrackId={project.selectedTrackId}
          onSelectTrack={(trackId) =>
            setProject((p) => ({ ...p, selectedTrackId: trackId }))
          }
          onAddSynthTrack={handleAddSynthTrack}
          onAddDrumTrack={handleAddDrumTrack}
          onDeleteTrack={handleDeleteTrack}
          onUpdateTrack={updateTrack}
        />

        {/* Center Stage: Score Display + Sequencer / Drum Machine + Piano Keyboard */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Score Notation Always Visible */}
          <MusicScoreDisplay
            project={project}
            currentStep={currentStep}
            activeBar={activeBar}
            isPlaying={isPlaying}
            liveActiveNotes={Array.from(liveActiveNotes)}
          />

          {/* Quick View Bar between Synth Roll & Drum Machine */}
          <div className="flex items-center justify-between px-4 py-1.5 bg-[#15171C] border-b border-[#23262F]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (firstSynthTrack) {
                    setProject((p) => ({
                      ...p,
                      selectedTrackId: firstSynthTrack.id,
                    }));
                  } else {
                    handleAddSynthTrack();
                  }
                }}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedTrack?.type === 'synth'
                    ? 'bg-[#252933] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Synth Sequencer
              </button>
              <button
                type="button"
                onClick={() => {
                  if (firstDrumTrack) {
                    setProject((p) => ({
                      ...p,
                      selectedTrackId: firstDrumTrack.id,
                    }));
                  } else {
                    handleAddDrumTrack();
                  }
                }}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedTrack?.type === 'drums'
                    ? 'bg-[#252933] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Drum Pads &amp; Pattern
              </button>
            </div>

            <span className="text-[11px] text-zinc-400 hidden sm:inline">
              {selectedTrack?.type === 'drums'
                ? 'Tap pads or keys 1–8 to trigger & overdub'
                : 'Click cells to write notes · Hold Rec to overdub'}
            </span>
          </div>

          {/* Active Track Editor (Piano Roll or Drum Machine) */}
          {selectedTrack?.type === 'drums' ? (
            <DrumMachine
              track={selectedTrack}
              bars={project.bars}
              currentStep={currentStep}
              isPlaying={isPlaying}
              activeBar={activeBar}
              activePadFlash={activePadFlash}
              clipboard={barClipboard}
              onChangeActiveBar={setActiveBar}
              onTriggerPad={handleTriggerDrumPad}
              onUpdateTrack={(updater) => updateTrack(selectedTrack.id, updater)}
              onCopyBar={handleCopyBar}
              onPasteBar={handlePasteBar}
            />
          ) : (
            selectedTrack && (
              <StepSequencer
                track={selectedTrack}
                allTracks={project.tracks}
                bars={project.bars}
                rootNote={project.rootNote}
                scaleMode={project.scaleMode}
                chordScaleActive={keyboardMode === 'chordScale'}
                chordScale={chordScaleInfo}
                currentStep={currentStep}
                isPlaying={isPlaying}
                activeBar={activeBar}
                clipboard={barClipboard}
                onChangeActiveBar={setActiveBar}
                onUpdateNotes={(notes) =>
                  updateTrack(selectedTrack.id, (t) => ({ ...t, notes }))
                }
                onAuditionNote={handleAuditionNote}
                onCopyBar={handleCopyBar}
                onPasteBar={handlePasteBar}
              />
            )
          )}

          {/* Bottom Piano Keyboard */}
          <PianoKeyboard
            baseOctave={baseOctave}
            velocity={keyboardVelocity}
            sustain={sustainPedal}
            rootNote={project.rootNote}
            scaleMode={project.scaleMode}
            keyboardMode={keyboardMode}
            currentChordSymbol={currentChordForScale?.symbol || null}
            chordScale={chordScaleInfo}
            scaleMidiNotes={scaleMidiNotes}
            preferFlat={preferFlat}
            activeNotes={liveActiveNotes}
            targetTrackName={
              selectedTrack?.type === 'synth'
                ? selectedTrack.name
                : firstSynthTrack?.name || 'Synth'
            }
            onChangeKeyboardMode={setKeyboardMode}
            onChangeBaseOctave={setBaseOctave}
            onChangeVelocity={setKeyboardVelocity}
            onToggleSustain={handleToggleSustain}
            onNoteOn={handleNoteOn}
            onNoteOff={handleNoteOff}
          />
        </main>

        {/* Right Performance Rail: Arpeggiator + Chord Builder */}
        <aside className="flex flex-col bg-[#14161A] border-l border-[#252830] w-full lg:w-[308px] shrink-0 overflow-hidden">
          <ArpeggiatorPanel
            arp={
              selectedTrack?.type === 'synth'
                ? selectedTrack.arp
                : firstSynthTrack?.arp || {
                    enabled: false,
                    direction: 'up',
                    rate: '1/16',
                    octaves: 2,
                    gate: 0.65,
                    latch: false,
                  }
            }
            disabled={selectedTrack?.type !== 'synth'}
            latchedNotes={latchedArpNotes}
            barProgression={barArpProgression}
            selectedChord={selectedChord}
            activeBarHasNotes={
              selectedTrack?.type === 'synth' &&
              project.tracks.some(
                (t) =>
                  t.type === 'synth' &&
                  (t.id === selectedTrack.id || !t.muted) &&
                  t.notes.some(
                    (n) => n.step < (activeBar + 1) * 16 && n.step + n.durationSteps > activeBar * 16
                  )
              )
            }
            onChangeArp={(patch: Partial<ArpConfig>) => {
              if (!selectedTrack || selectedTrack.type !== 'synth') return;
              updateTrack(selectedTrack.id, (t) => ({
                ...t,
                arp: { ...t.arp, ...patch },
              }));
            }}
            onClearLatch={() => {
              setBarArpProgression(null);
              setLatchedArpNotes([]);
              setLiveActiveNotes(new Set());
              audioEngine.stopAllLiveNotes();
            }}
            onLoadSelectedChord={() => {
              if (!selectedTrack || selectedTrack.type !== 'synth') return;
              if (selectedChord.midiNotes.length === 0) return;
              audioEngine.ensureContext();
              audioEngine.stopAllLiveNotes();
              setBarArpProgression(null);
              setLatchedArpNotes([...selectedChord.midiNotes]);
              updateTrack(selectedTrack.id, (t) => ({
                ...t,
                arp: { ...t.arp, enabled: true, latch: true },
              }));
              showToast(`Arpeggiating ${selectedChord.symbol}`);
            }}
            onLoadBarNotes={() => {
              if (!selectedTrack || selectedTrack.type !== 'synth') return;
              const barStart = activeBar * 16;
              const barEnd = barStart + 16;
              const selectedHasNotes = selectedTrack.notes.some(
                (n) => n.step < barEnd && n.step + n.durationSteps > barStart
              );
              const sourceNotes = selectedHasNotes
                ? selectedTrack.notes
                : project.tracks
                    .filter((t) => t.type === 'synth' && !t.muted)
                    .flatMap((t) => t.notes);

              const segments = extractBarChordSegments(
                sourceNotes,
                barStart,
                preferFlat
              );
              if (segments.length === 0) return;

              audioEngine.ensureContext();
              audioEngine.stopAllLiveNotes();
              setBarArpProgression(segments);
              setLatchedArpNotes(segments[0].midiNotes);
              updateTrack(selectedTrack.id, (t) => ({
                ...t,
                arp: { ...t.arp, enabled: true, latch: true },
              }));
              if (segments.length > 1) {
                showToast(
                  `Loaded ${segments.length} chord changes (${segments.map((s) => s.symbol).join(' → ')}) from Bar ${activeBar + 1}`
                );
              } else {
                showToast(
                  `Loaded ${segments[0].symbol} from Bar ${activeBar + 1}`
                );
              }
            }}
            onStampArpToBar={handleStampArpToBar}
          />

          <ChordBuilderPanel
            rootNote={project.rootNote}
            scaleMode={project.scaleMode}
            activeBar={activeBar}
            activeSegmentName={activeSegment.name}
            activeSegmentNoteCount={activeSegmentNoteCount}
            selectedTrackNoteCount={selectedTrackNoteCount}
            isSynthTrackSelected={selectedTrack?.type === 'synth'}
            selectedChord={selectedChord}
            onSelectChord={setSelectedChord}
            onChangeKey={(rootNote: number, scaleMode: ScaleMode) => {
              setProject((p) => ({ ...p, rootNote, scaleMode }));
              const tonic = getDiatonicChords(rootNote, scaleMode, 4, true)[0];
              if (tonic) {
                setSelectedChord({ symbol: tonic.symbol, midiNotes: tonic.midiNotes });
              }
            }}
            onAuditionChordStart={handleAuditionChordStart}
            onAuditionChordStop={handleAuditionChordStop}
            onInsertChord={handleInsertChord}
            onAdjustSegmentNotes={handleAdjustSegmentNotes}
          />
        </aside>
      </div>

      {/* Hardware MIDI Configuration Modal */}
      <MidiDeviceModal
        open={midiModalOpen}
        status={midiStatus}
        selectedInputId={selectedMidiInput}
        selectedOutputId={selectedMidiOutput}
        sendSequenceToMidiOut={sendMidiOut}
        channelFilter={midiChannelFilter}
        recentLogs={midiLogs}
        onClose={() => setMidiModalOpen(false)}
        onRefreshMidi={() => void webMidiManager.connect()}
        onSelectInput={(id) => {
          setSelectedMidiInput(id);
          webMidiManager.setSelectedInput(id);
        }}
        onSelectOutput={(id) => {
          setSelectedMidiOutput(id);
          webMidiManager.setSelectedOutput(id);
        }}
        onToggleSendOut={setSendMidiOut}
        onChangeChannelFilter={(ch) => {
          setMidiChannelFilter(ch);
          webMidiManager.setChannelFilter(ch);
        }}
      />

      <ShareQrModal
        open={shareQrModalOpen}
        project={project}
        onClose={() => setShareQrModalOpen(false)}
        onNotify={showToast}
      />

      <SpotifyImportModal
        open={spotifyImportOpen}
        onClose={() => setSpotifyImportOpen(false)}
        onLoadProject={handleLoadSpotifyProject}
      />

      {/* Non-intrusive Action Feedback Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 rounded-md border border-[#2F3440] bg-[#181B21] px-3.5 py-2 text-xs font-medium text-zinc-100 shadow-lg">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
