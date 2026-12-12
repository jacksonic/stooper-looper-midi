import React, { useMemo, useState } from 'react';
import { Plus, Volume2, Wand2 } from 'lucide-react';
import {
  ChordInversion,
  ChordQuality,
  ScaleMode,
} from '../types/music';
import {
  buildChordMidiNotes,
  CHORD_INTERVALS,
  ChordMatchMode,
  getDiatonicChords,
  midiToNoteName,
  NOTE_NAMES_SHARP,
  SCALE_DEFINITIONS,
} from '../utils/musicTheory';

interface SelectedChordInfo {
  symbol: string;
  midiNotes: number[];
}

interface ChordBuilderPanelProps {
  rootNote: number;
  scaleMode: ScaleMode;
  activeBar: number;
  activeSegmentName: string;
  activeSegmentNoteCount: number;
  selectedTrackNoteCount: number;
  isSynthTrackSelected: boolean;
  selectedChord: SelectedChordInfo;
  onSelectChord: (chord: SelectedChordInfo) => void;
  onChangeKey: (rootNote: number, scaleMode: ScaleMode) => void;
  onAuditionChordStart: (midiNotes: number[]) => void;
  onAuditionChordStop: (midiNotes: number[]) => void;
  onInsertChord: (midiNotes: number[], localStep: number, durationSteps: number) => void;
  onAdjustSegmentNotes: (options: {
    scope: 'segment' | 'track';
    mode: ChordMatchMode;
  }) => void;
}

const QUALITIES: ChordQuality[] = [
  'maj',
  'min',
  '7',
  'maj7',
  'm7',
  'dim',
  'sus2',
  'sus4',
  'add9',
];

export const ChordBuilderPanel: React.FC<ChordBuilderPanelProps> = ({
  rootNote,
  scaleMode,
  activeBar,
  activeSegmentName,
  activeSegmentNoteCount,
  selectedTrackNoteCount,
  isSynthTrackSelected,
  selectedChord,
  onSelectChord,
  onChangeKey,
  onAuditionChordStart,
  onAuditionChordStop,
  onInsertChord,
  onAdjustSegmentNotes,
}) => {
  const [useSevenths, setUseSevenths] = useState(true);
  const [insertBeat, setInsertBeat] = useState<number>(0); // 0, 4, 8, 12
  const [insertDuration, setInsertDuration] = useState<number>(8); // 4, 8, 16
  const [customRoot, setCustomRoot] = useState<number>(rootNote);
  const [customQuality, setCustomQuality] = useState<ChordQuality>('maj7');
  const [inversion, setInversion] = useState<ChordInversion>(0);
  const [spread, setSpread] = useState<boolean>(false);
  const [heldPreviewNotes, setHeldPreviewNotes] = useState<number[]>([]);
  const [adjustScope, setAdjustScope] = useState<'segment' | 'track'>('segment');
  const [adjustMode, setAdjustMode] = useState<ChordMatchMode>('chordTones');

  const diatonicChords = useMemo(
    () => getDiatonicChords(rootNote, scaleMode, 4, useSevenths),
    [rootNote, scaleMode, useSevenths]
  );

  const customChordNotes = useMemo(
    () => buildChordMidiNotes(customRoot, 4, customQuality, inversion, spread),
    [customRoot, customQuality, inversion, spread]
  );

  const customChordSymbol = `${NOTE_NAMES_SHARP[customRoot]}${CHORD_INTERVALS[customQuality].suffix}`;

  const startPreview = (symbol: string, notes: number[]) => {
    onSelectChord({ symbol, midiNotes: notes });
    setHeldPreviewNotes(notes);
    onAuditionChordStart(notes);
  };

  const stopPreview = () => {
    if (heldPreviewNotes.length > 0) {
      onAuditionChordStop(heldPreviewNotes);
      setHeldPreviewNotes([]);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
      {/* Header + Key Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xs font-semibold text-zinc-200">
            Chord Builder
          </h3>
          <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#22252E] rounded p-0.5">
            <button
              type="button"
              onClick={() => setUseSevenths(false)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                !useSevenths
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Triads
            </button>
            <button
              type="button"
              onClick={() => setUseSevenths(true)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                useSevenths
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              7ths
            </button>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          <select
            value={rootNote}
            onChange={(e) => {
              const nextRoot = Number(e.target.value);
              onChangeKey(nextRoot, scaleMode);
              setCustomRoot(nextRoot);
            }}
            aria-label="Key Root Note"
            className="col-span-2 bg-[#181B21] border border-[#2A2E38] rounded px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
          >
            {NOTE_NAMES_SHARP.map((name, idx) => (
              <option key={name} value={idx}>
                Key: {name}
              </option>
            ))}
          </select>

          <select
            value={scaleMode}
            onChange={(e) =>
              onChangeKey(rootNote, e.target.value as ScaleMode)
            }
            aria-label="Scale Mode"
            className="col-span-3 bg-[#181B21] border border-[#2A2E38] rounded px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
          >
            {(Object.keys(SCALE_DEFINITIONS) as ScaleMode[]).map((mode) => (
              <option key={mode} value={mode}>
                {SCALE_DEFINITIONS[mode].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Placement Controls */}
      <div className="flex items-center justify-between gap-2 bg-[#0C0E11] border border-[#22252E] rounded px-2.5 py-1.5">
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-zinc-400">Bar {activeBar + 1} Beat</span>
          {[0, 4, 8, 12].map((step, idx) => (
            <button
              key={step}
              type="button"
              onClick={() => setInsertBeat(step)}
              className={`w-5 h-5 rounded text-[11px] font-mono cursor-pointer ${
                insertBeat === step
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:bg-[#1D212A] hover:text-zinc-200'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>

        <select
          value={insertDuration}
          onChange={(e) => setInsertDuration(Number(e.target.value))}
          aria-label="Inserted chord duration"
          className="bg-[#181B21] border border-[#282C35] rounded px-1.5 py-0.5 text-[11px] font-mono text-zinc-200 outline-none"
        >
          <option value={4}>1 Beat</option>
          <option value={8}>2 Beats</option>
          <option value={16}>1 Bar</option>
        </select>
      </div>

      {/* Diatonic Chord Palette */}
      <div>
        <div className="text-[11px] text-zinc-400 mb-1.5">
          Scale Chords (Hold to Play · + to Insert)
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {diatonicChords.map((chord) => {
            const voiced = buildChordMidiNotes(
              chord.rootPc,
              4,
              chord.quality,
              inversion,
              spread
            );
            const isSelected = selectedChord.symbol === chord.symbol;
            return (
              <div
                key={`${chord.degree}-${chord.symbol}`}
                className={`flex items-stretch rounded border overflow-hidden transition-colors ${
                  isSelected
                    ? 'border-amber-500/70 bg-amber-500/10'
                    : 'border-[#262A34] bg-[#16191F]'
                }`}
              >
                <button
                  type="button"
                  onPointerDown={() => startPreview(chord.symbol, voiced)}
                  onPointerUp={stopPreview}
                  onPointerLeave={stopPreview}
                  className="flex-1 flex items-center justify-between px-2.5 py-1.5 text-left hover:bg-[#1E222B] active:bg-amber-500/20 transition-colors cursor-pointer min-w-0"
                >
                  <span className="text-xs font-semibold text-zinc-100 truncate">
                    {chord.symbol}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400 ml-1 shrink-0">
                    {chord.degree}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!isSynthTrackSelected}
                  onClick={() => {
                    onSelectChord({ symbol: chord.symbol, midiNotes: voiced });
                    onInsertChord(voiced, insertBeat, insertDuration);
                  }}
                  title={
                    isSynthTrackSelected
                      ? `Insert ${chord.symbol} at Bar ${activeBar + 1}`
                      : 'Select a synth track to insert chords'
                  }
                  className="px-2 border-l border-[#262A34] bg-[#1B1F27] hover:bg-amber-500 hover:text-zinc-950 text-zinc-300 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Voicing Builder */}
      <div className="border-t border-[#23262F] pt-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-300">
            Custom Voicing
          </span>
          <span className="font-mono text-[11px] text-amber-300">
            {customChordSymbol} ({customChordNotes.map((m) => midiToNoteName(m)).join('-')})
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={customRoot}
            onChange={(e) => {
              const r = Number(e.target.value);
              setCustomRoot(r);
              const sym = `${NOTE_NAMES_SHARP[r]}${CHORD_INTERVALS[customQuality].suffix}`;
              onSelectChord({
                symbol: sym,
                midiNotes: buildChordMidiNotes(r, 4, customQuality, inversion, spread),
              });
            }}
            aria-label="Custom chord root"
            className="bg-[#181B21] border border-[#2A2E38] rounded px-2 py-1 text-xs text-zinc-100 outline-none"
          >
            {NOTE_NAMES_SHARP.map((name, idx) => (
              <option key={name} value={idx}>
                Root: {name}
              </option>
            ))}
          </select>

          <select
            value={customQuality}
            onChange={(e) => {
              const q = e.target.value as ChordQuality;
              setCustomQuality(q);
              const sym = `${NOTE_NAMES_SHARP[customRoot]}${CHORD_INTERVALS[q].suffix}`;
              onSelectChord({
                symbol: sym,
                midiNotes: buildChordMidiNotes(customRoot, 4, q, inversion, spread),
              });
            }}
            aria-label="Custom chord quality"
            className="bg-[#181B21] border border-[#2A2E38] rounded px-2 py-1 text-xs text-zinc-100 outline-none"
          >
            {QUALITIES.map((q) => (
              <option key={q} value={q}>
                {CHORD_INTERVALS[q].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#22252E] rounded p-0.5">
            {([0, 1, 2] as ChordInversion[]).map((inv) => (
              <button
                key={inv}
                type="button"
                onClick={() => setInversion(inv)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                  inversion === inv
                    ? 'bg-[#252A35] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {inv === 0 ? 'Root' : inv === 1 ? '1st' : '2nd'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSpread((s) => !s)}
            className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
              spread
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                : 'bg-[#171A20] border-[#262A33] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Open Voicing
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onPointerDown={() => startPreview(customChordSymbol, customChordNotes)}
            onPointerUp={stopPreview}
            onPointerLeave={stopPreview}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded border border-[#2A2F3A] bg-[#181B22] hover:bg-[#222731] text-xs font-medium text-zinc-200 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Audition</span>
          </button>
          <button
            type="button"
            disabled={!isSynthTrackSelected}
            onClick={() => {
              onSelectChord({ symbol: customChordSymbol, midiNotes: customChordNotes });
              onInsertChord(customChordNotes, insertBeat, insertDuration);
            }}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Insert Chord</span>
          </button>
        </div>
      </div>

      {/* Adjust Current Segment Existing Notes to Match Selected Chord */}
      <div className="border-t border-[#23262F] pt-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-zinc-300">
            Match Segment Notes
          </span>
          <span className="font-mono text-[11px] font-semibold text-amber-300 truncate">
            {selectedChord.symbol}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-0.5 bg-[#0C0E11] border border-[#22252E] rounded p-0.5">
            <button
              type="button"
              onClick={() => setAdjustScope('segment')}
              className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                adjustScope === 'segment'
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Adjust all synth tracks in the active segment"
            >
              All Synths
            </button>
            <button
              type="button"
              disabled={!isSynthTrackSelected}
              onClick={() => setAdjustScope('track')}
              className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
                adjustScope === 'track' && isSynthTrackSelected
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Adjust only the currently selected synth track"
            >
              Active Track
            </button>
          </div>

          <div className="flex items-center gap-0.5 bg-[#0C0E11] border border-[#22252E] rounded p-0.5">
            <button
              type="button"
              onClick={() => setAdjustMode('chordTones')}
              className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                adjustMode === 'chordTones'
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Snap existing notes strictly to tones of the selected chord"
            >
              Chord Tones
            </button>
            <button
              type="button"
              onClick={() => setAdjustMode('chordScale')}
              className={`flex-1 py-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                adjustMode === 'chordScale'
                  ? 'bg-[#252A35] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Snap existing notes to the scale for the selected chord"
            >
              Chord Scale
            </button>
          </div>
        </div>

        {(() => {
          const effectiveScope =
            adjustScope === 'track' && isSynthTrackSelected
              ? 'track'
              : 'segment';
          const targetCount =
            effectiveScope === 'track'
              ? selectedTrackNoteCount
              : activeSegmentNoteCount;
          return (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={
                  targetCount === 0 || selectedChord.midiNotes.length === 0
                }
                onClick={() =>
                  onAdjustSegmentNotes({
                    scope: effectiveScope,
                    mode: adjustMode,
                  })
                }
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Wand2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  Adjust {effectiveScope === 'segment' ? 'Segment' : 'Track'} to{' '}
                  {selectedChord.symbol}
                </span>
              </button>
              <div className="flex items-center justify-between text-[10px] text-zinc-500 tabular-nums">
                <span className="truncate">
                  Segment: {activeSegmentName}
                </span>
                <span className="shrink-0 font-mono">
                  {targetCount} {targetCount === 1 ? 'note' : 'notes'}
                </span>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
