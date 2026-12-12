import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardPaste, Copy, Layers, Trash2 } from 'lucide-react';
import { BarClipboard, BarsCount, NoteEvent, ScaleMode, Track } from '../types/music';
import {
  ChordScaleInfo,
  detectChordFromMidiNotes,
  isBlackKey,
  isNoteInScale,
  midiToNoteName,
} from '../utils/musicTheory';

interface StepSequencerProps {
  track: Track;
  allTracks: Track[];
  bars: BarsCount;
  rootNote: number;
  scaleMode: ScaleMode;
  chordScaleActive?: boolean;
  chordScale?: ChordScaleInfo;
  currentStep: number;
  isPlaying: boolean;
  activeBar: number;
  clipboard: BarClipboard | null;
  onChangeActiveBar: (bar: number) => void;
  onUpdateNotes: (notes: NoteEvent[]) => void;
  onAuditionNote: (midi: number) => void;
  onCopyBar: () => void;
  onPasteBar: () => void;
}

const DURATION_OPTIONS = [
  { steps: 1, label: '1/16' },
  { steps: 2, label: '1/8' },
  { steps: 4, label: '1/4' },
  { steps: 8, label: '1/2' },
  { steps: 16, label: '1 Bar' },
];

const MIN_MIDI = 24; // C1
const MAX_MIDI = 96; // C7 (6 full octaves: C1–C7)
const OCTAVE_JUMPS = [6, 5, 4, 3, 2, 1];

export const StepSequencer: React.FC<StepSequencerProps> = ({
  track,
  allTracks,
  bars,
  rootNote,
  scaleMode,
  chordScaleActive = false,
  chordScale,
  currentStep,
  isPlaying,
  activeBar,
  clipboard,
  onChangeActiveBar,
  onUpdateNotes,
  onAuditionNote,
  onCopyBar,
  onPasteBar,
}) => {
  const [noteDuration, setNoteDuration] = useState<number>(2);
  const [rowHeight, setRowHeight] = useState<number>(16); // 16px compact, 20px standard
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Full 6-octave range from C7 down to C1
  const pitchRows = useMemo(() => {
    const rows: number[] = [];
    for (let m = MAX_MIDI; m >= MIN_MIDI; m--) {
      rows.push(m);
    }
    return rows;
  }, []);

  const barStartStep = activeBar * 16;
  const barEndStep = barStartStep + 16;

  // Identify which octaves contain notes in the current bar (for quick octave indicators)
  const octavesWithNotes = useMemo(() => {
    const set = new Set<number>();
    for (const n of track.notes) {
      if (n.step >= barStartStep && n.step < barEndStep) {
        const oct = Math.floor(n.midi / 12) - 1;
        set.add(oct);
      }
    }
    return set;
  }, [track.notes, barStartStep, barEndStep]);

  const scrollToMidi = (targetMidi: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const rowIndex = MAX_MIDI - targetMidi;
    const targetY = rowIndex * rowHeight - container.clientHeight / 2 + rowHeight / 2;
    container.scrollTop = Math.max(0, targetY);
  };

  // Auto-center scroll when switching tracks
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (track.notes.length > 0) {
      const sorted = [...track.notes].map((n) => n.midi).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      scrollToMidi(median);
    } else {
      const defaultCenter = track.synth.presetId === 'sub-bass' ? 42 : 66; // F#2 or F#4
      scrollToMidi(defaultCenter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id]);

  const handleCellClick = (midi: number, localStep: number) => {
    const absStep = barStartStep + localStep;
    const existing = track.notes.find(
      (n) =>
        n.midi === midi &&
        absStep >= n.step &&
        absStep < n.step + n.durationSteps
    );

    if (existing) {
      onUpdateNotes(track.notes.filter((n) => n.id !== existing.id));
    } else {
      const clampedDur = Math.min(noteDuration, bars * 16 - absStep);
      const newNote: NoteEvent = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        midi,
        step: absStep,
        durationSteps: Math.max(1, clampedDur),
        velocity: 100,
      };
      onUpdateNotes([...track.notes, newNote]);
      onAuditionNote(midi);
    }
  };

  const handleClearBar = () => {
    onUpdateNotes(
      track.notes.filter(
        (n) => n.step < barStartStep || n.step >= barEndStep
      )
    );
  };

  const handleDuplicateBarToAll = () => {
    const barNotes = track.notes.filter(
      (n) => n.step >= barStartStep && n.step < barEndStep
    );
    const cloned: NoteEvent[] = [];
    for (let b = 0; b < bars; b++) {
      for (const n of barNotes) {
        const local = n.step - barStartStep;
        cloned.push({
          ...n,
          id: `n-${b}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          step: b * 16 + local,
        });
      }
    }
    onUpdateNotes(cloned);
  };

  const localPlayStep =
    isPlaying && currentStep >= barStartStep && currentStep < barEndStep
      ? currentStep - barStartStep
      : -1;

  const preferFlat = [5, 10, 3, 8, 1].includes(rootNote);

  const chordScalePcSet = useMemo(() => {
    if (!chordScaleActive || !chordScale) return null;
    return new Set(
      chordScale.intervals.map((iv) => (chordScale.rootPc + iv) % 12)
    );
  }, [chordScaleActive, chordScale]);

  const activeBarBeatChords = useMemo(() => {
    const synthTracks = allTracks.filter((t) => t.type === 'synth' && !t.muted);
    return [0, 1, 2, 3].map((beatIdx) => {
      const bStart = barStartStep + beatIdx * 4;
      const bEnd = bStart + 4;
      const trackNotes: number[] = [];
      const mixNotes: number[] = [];

      for (const n of track.notes) {
        if (n.step < bEnd && n.step + n.durationSteps > bStart) {
          trackNotes.push(n.midi);
        }
      }
      for (const trk of synthTracks) {
        for (const n of trk.notes) {
          if (n.step < bEnd && n.step + n.durationSteps > bStart) {
            mixNotes.push(n.midi);
          }
        }
      }

      const trackDetected = detectChordFromMidiNotes(trackNotes, preferFlat);
      if (trackDetected && trackDetected.isChord) return trackDetected.symbol;
      const mixDetected = detectChordFromMidiNotes(mixNotes, preferFlat);
      return mixDetected?.symbol || '—';
    });
  }, [allTracks, track.notes, barStartStep, preferFlat]);

  return (
    <section className="flex flex-col flex-1 min-h-0 bg-[#111317] px-4 py-2.5">
      {/* Sequencer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Piano Roll
          </h3>
          {/* Bar Selector Tabs */}
          <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#23262F] rounded p-0.5">
            {Array.from({ length: bars }).map((_, bIdx) => {
              const isPlayingThisBar =
                isPlaying && Math.floor(currentStep / 16) === bIdx;
              return (
                <button
                  key={bIdx}
                  type="button"
                  onClick={() => onChangeActiveBar(bIdx)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap ${
                    activeBar === bIdx
                      ? 'bg-amber-500 text-zinc-950 font-semibold'
                      : isPlayingThisBar
                        ? 'bg-[#222731] text-amber-300'
                        : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Bar {bIdx + 1}
                </button>
              );
            })}
          </div>

          {/* Quick Octave Jump Buttons (C1–C6) */}
          <div className="hidden sm:flex items-center gap-0.5 bg-[#0C0E11] border border-[#23262F] rounded p-0.5">
            <span className="text-[10px] text-zinc-500 px-1">Jump</span>
            {[1, 2, 3, 4, 5, 6].map((oct) => {
              const hasNotes = octavesWithNotes.has(oct);
              return (
                <button
                  key={oct}
                  type="button"
                  onClick={() => scrollToMidi((oct + 1) * 12 + 6)}
                  title={`Scroll to Octave C${oct}`}
                  className={`relative px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors cursor-pointer ${
                    hasNotes
                      ? 'text-amber-300 hover:bg-[#1E222B] font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1A1D24]'
                  }`}
                >
                  C{oct}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Note Duration Brush */}
          <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#23262F] rounded p-0.5">
            <span className="text-[11px] text-zinc-400 px-1.5">Len</span>
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.steps}
                type="button"
                onClick={() => setNoteDuration(opt.steps)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                  noteDuration === opt.steps
                    ? 'bg-[#252A34] text-zinc-100 font-medium'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Row Density Toggle */}
          <div className="flex items-center gap-0.5 bg-[#0C0E11] border border-[#23262F] rounded p-0.5">
            <button
              type="button"
              onClick={() => setRowHeight(14)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                rowHeight === 14
                  ? 'bg-[#252A34] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Compact rows (shows ~3 octaves at once)"
            >
              Dense
            </button>
            <button
              type="button"
              onClick={() => setRowHeight(18)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                rowHeight === 18
                  ? 'bg-[#252A34] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Standard row height"
            >
              Tall
            </button>
          </div>

          <button
            type="button"
            onClick={onCopyBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1E222A] text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap"
            title={`Copy Bar ${activeBar + 1} notes (Ctrl/Cmd+C)`}
          >
            <Copy className="w-3 h-3 text-amber-400" />
            <span>Copy Bar</span>
          </button>

          <button
            type="button"
            disabled={!clipboard || clipboard.type !== 'synth'}
            onClick={onPasteBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1E222A] text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed"
            title={
              clipboard?.type === 'synth'
                ? `Paste Bar ${clipboard.sourceBar + 1} from ${clipboard.sourceTrackName} into Bar ${activeBar + 1} (Ctrl/Cmd+V)`
                : 'Copy a synth bar first'
            }
          >
            <ClipboardPaste className="w-3 h-3 text-sky-400" />
            <span>
              {clipboard?.type === 'synth'
                ? `Paste (B${clipboard.sourceBar + 1})`
                : 'Paste Bar'}
            </span>
          </button>

          {bars > 1 && (
            <button
              type="button"
              onClick={handleDuplicateBarToAll}
              className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1E222A] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
              title="Copy current bar to all bars"
            >
              <Layers className="w-3 h-3" />
              <span>Fill Bars</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleClearBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-red-950/40 hover:border-red-800/50 text-[11px] text-zinc-300 hover:text-red-200 cursor-pointer whitespace-nowrap"
            title="Clear notes in current bar"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Mobile / Narrow Octave Quick Strip */}
      <div className="flex sm:hidden items-center gap-1 mb-1.5 overflow-x-auto">
        <span className="text-[10px] text-zinc-500">Octave:</span>
        {OCTAVE_JUMPS.slice().reverse().map((oct) => (
          <button
            key={oct}
            type="button"
            onClick={() => scrollToMidi((oct + 1) * 12 + 6)}
            className={`px-2 py-0.5 rounded text-[10px] font-mono border border-[#23262F] cursor-pointer ${
              octavesWithNotes.has(oct)
                ? 'bg-[#1D212A] text-amber-300'
                : 'bg-[#0C0E11] text-zinc-400'
            }`}
          >
            C{oct}
          </button>
        ))}
      </div>

      {/* 4-Beat Detected Chord Strip */}
      <div className="flex items-center mb-0.5 pl-12 pr-1.5">
        <div className="grid grid-cols-4 flex-1 gap-1">
          {activeBarBeatChords.map((chordSymbol, bIdx) => {
            const isBeatPlaying =
              localPlayStep >= bIdx * 4 && localPlayStep < (bIdx + 1) * 4;
            return (
              <div
                key={bIdx}
                className={`flex items-center justify-between px-2 py-0.5 rounded-xs text-[10px] font-mono border transition-colors ${
                  isBeatPlaying
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 font-semibold'
                    : 'bg-[#0E1014] border-[#1C2029] text-zinc-400'
                }`}
              >
                <span>B{bIdx + 1}</span>
                <span className={chordSymbol !== '—' ? 'text-zinc-200' : 'text-zinc-600'}>
                  {chordSymbol}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Header Numbers */}
      <div className="flex items-center mb-1 pl-12 pr-1.5">
        <div className="grid grid-cols-16 flex-1 gap-px">
          {Array.from({ length: 16 }).map((_, s) => (
            <div
              key={s}
              className={`text-center font-mono text-[10px] py-0.5 tabular-nums ${
                localPlayStep === s
                  ? 'text-amber-400 font-bold'
                  : s % 4 === 0
                    ? 'text-zinc-300'
                    : 'text-zinc-500'
              }`}
            >
              {s + 1}
            </div>
          ))}
        </div>
      </div>

      {/* Scrollable 6-Octave Pitch Grid (C1–C7) */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto border border-[#22252E] rounded bg-[#0C0E11]"
      >
        {pitchRows.map((midi) => {
          const black = isBlackKey(midi);
          const pc = ((midi % 12) + 12) % 12;
          const inScale = isNoteInScale(midi, rootNote, scaleMode);
          const inChordScale = chordScalePcSet ? chordScalePcSet.has(pc) : false;
          const isChordScaleRoot =
            chordScaleActive && chordScale ? pc === chordScale.rootPc : false;
          const noteLabel = midiToNoteName(midi);
          const isOctaveC = midi % 12 === 0;

          return (
            <div
              key={midi}
              style={{ height: `${rowHeight}px`, minHeight: `${rowHeight}px` }}
              className={`flex items-stretch border-b ${
                isOctaveC ? 'border-[#2B303C]' : 'border-[#161920]'
              }`}
            >
              {/* Pitch Key Label */}
              <button
                type="button"
                onClick={() => onAuditionNote(midi)}
                className={`w-12 shrink-0 flex items-center justify-between px-1.5 text-[10px] font-mono border-r border-[#23262F] cursor-pointer transition-colors ${
                  inChordScale
                    ? isChordScaleRoot
                      ? 'bg-amber-500/20 text-amber-200 font-semibold hover:bg-amber-500/30'
                      : 'bg-amber-500/10 text-zinc-100 hover:bg-amber-500/18'
                    : isOctaveC
                      ? 'bg-[#1D212A] text-zinc-100 font-semibold hover:bg-[#262B37]'
                      : black
                        ? 'bg-[#111318] text-zinc-400 hover:bg-[#1B1E26]'
                        : 'bg-[#161920] text-zinc-300 hover:bg-[#222630]'
                }`}
              >
                <span>{noteLabel}</span>
                {chordScaleActive ? (
                  inChordScale && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isChordScaleRoot ? 'bg-amber-400' : 'bg-amber-400/65'
                      }`}
                      title={isChordScaleRoot ? 'Chord Scale Root' : 'In Chord Scale'}
                    />
                  )
                ) : (
                  inScale && (
                    <span
                      className="w-1 h-1 rounded-full bg-amber-400/70"
                      title="In Key"
                    />
                  )
                )}
              </button>

              {/* 16 Steps */}
              <div className="grid grid-cols-16 flex-1 gap-px bg-[#15181E]">
                {Array.from({ length: 16 }).map((_, s) => {
                  const absStep = barStartStep + s;
                  const noteAtCell = track.notes.find(
                    (n) =>
                      n.midi === midi &&
                      absStep >= n.step &&
                      absStep < n.step + n.durationSteps
                  );
                  const isNoteStart = noteAtCell?.step === absStep;
                  const isBeatStart = s % 4 === 0;
                  const isPlayhead = localPlayStep === s;

                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleCellClick(midi, s)}
                      aria-label={`${noteLabel} step ${s + 1}`}
                      className={`relative h-full transition-colors cursor-pointer ${
                        noteAtCell
                          ? 'opacity-100'
                          : isPlayhead
                            ? inChordScale
                              ? 'bg-amber-500/25'
                              : 'bg-amber-500/15'
                            : chordScaleActive
                              ? inChordScale
                                ? isChordScaleRoot
                                  ? isBeatStart
                                    ? 'bg-amber-500/[0.15] hover:bg-amber-500/[0.24]'
                                    : 'bg-amber-500/[0.11] hover:bg-amber-500/[0.20]'
                                  : isBeatStart
                                    ? 'bg-amber-500/[0.09] hover:bg-amber-500/[0.18]'
                                    : 'bg-amber-500/[0.06] hover:bg-amber-500/[0.15]'
                                : isBeatStart
                                  ? 'bg-[#111318] hover:bg-[#1D2028]'
                                  : 'bg-[#0E1014] hover:bg-[#1A1D24]'
                              : inScale
                                ? isBeatStart
                                  ? 'bg-[#171B22] hover:bg-[#232833]'
                                  : 'bg-[#13161C] hover:bg-[#1F242E]'
                                : isBeatStart
                                  ? 'bg-[#111318] hover:bg-[#1D2028]'
                                  : 'bg-[#0E1014] hover:bg-[#1A1D24]'
                      }`}
                      style={
                        noteAtCell
                          ? {
                              backgroundColor: track.color,
                              opacity: isNoteStart ? 0.95 : 0.72,
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
