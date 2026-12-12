import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ScaleMode } from '../types/music';
import {
  ChordScaleInfo,
  isBlackKey,
  isNoteInScale,
  MIDI_TO_QWERTY_LABEL,
  midiToNoteName,
  SCALE_QWERTY_KEYS,
} from '../utils/musicTheory';

interface PianoKeyboardProps {
  baseOctave: number;
  velocity: number;
  sustain: boolean;
  rootNote: number;
  scaleMode: ScaleMode;
  keyboardMode: 'piano' | 'chordScale';
  currentChordSymbol: string | null;
  chordScale: ChordScaleInfo;
  scaleMidiNotes: number[];
  preferFlat?: boolean;
  activeNotes: Set<number>;
  targetTrackName: string;
  onChangeKeyboardMode: (mode: 'piano' | 'chordScale') => void;
  onChangeBaseOctave: (oct: number) => void;
  onChangeVelocity: (vel: number) => void;
  onToggleSustain: () => void;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  baseOctave,
  velocity,
  sustain,
  rootNote,
  scaleMode,
  keyboardMode,
  currentChordSymbol,
  chordScale,
  scaleMidiNotes,
  preferFlat = false,
  activeNotes,
  targetTrackName,
  onChangeKeyboardMode,
  onChangeBaseOctave,
  onChangeVelocity,
  onToggleSustain,
  onNoteOn,
  onNoteOff,
}) => {
  const [labelMode, setLabelMode] = useState<'both' | 'notes' | 'off'>('both');
  const pointerDownMidiRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);

  // 29 keys: 2 octaves + 5 semitones (e.g. C3 to E5)
  const startMidi = (baseOctave + 1) * 12;
  const totalKeys = 29;

  const { whiteKeys, blackKeys } = useMemo(() => {
    const whites: { midi: number; index: number }[] = [];
    const blacks: { midi: number; leftPercent: number }[] = [];

    let whiteCount = 0;
    for (let i = 0; i < totalKeys; i++) {
      const m = startMidi + i;
      if (!isBlackKey(m)) {
        whites.push({ midi: m, index: whiteCount });
        whiteCount++;
      }
    }

    const totalWhites = whites.length;
    let wIdx = 0;
    for (let i = 0; i < totalKeys; i++) {
      const m = startMidi + i;
      if (!isBlackKey(m)) {
        wIdx++;
      } else {
        // Place black key centered between wIdx - 1 and wIdx
        const leftPercent = ((wIdx - 0.34) / totalWhites) * 100;
        blacks.push({ midi: m, leftPercent });
      }
    }

    return { whiteKeys: whites, blackKeys: blacks };
  }, [startMidi]);

  const handleKeyUp = useCallback(() => {
    isDraggingRef.current = false;
    activePointerIdRef.current = null;
    if (pointerDownMidiRef.current !== null) {
      onNoteOff(pointerDownMidiRef.current);
      pointerDownMidiRef.current = null;
    }
  }, [onNoteOff]);

  useEffect(() => {
    const onGlobalRelease = () => handleKeyUp();
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      window.removeEventListener('blur', onGlobalRelease);
    };
  }, [handleKeyUp]);

  const handleKeyDown = (e: React.PointerEvent, midi: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    isDraggingRef.current = true;
    activePointerIdRef.current = e.pointerId;
    if (pointerDownMidiRef.current !== midi) {
      if (pointerDownMidiRef.current !== null) {
        onNoteOff(pointerDownMidiRef.current);
      }
      pointerDownMidiRef.current = midi;
      onNoteOn(midi, velocity);
    }
  };

  const handleKeyEnter = (e: React.PointerEvent, midi: number) => {
    if (!isDraggingRef.current) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      handleKeyUp();
      return;
    }
    if (
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    if (pointerDownMidiRef.current !== midi) {
      if (pointerDownMidiRef.current !== null) {
        onNoteOff(pointerDownMidiRef.current);
      }
      pointerDownMidiRef.current = midi;
      onNoteOn(midi, velocity);
    }
  };

  const blackKeyWidthPct = (0.64 / whiteKeys.length) * 100;

  return (
    <section
      className="border-t border-[#252830] bg-[#14161A] px-4 py-2.5 select-none"
      onPointerUp={handleKeyUp}
      onPointerLeave={handleKeyUp}
    >
      {/* Keyboard Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Keyboard
          </span>

          {/* Mode Toggle: Piano vs Chord Scale */}
          <div className="flex items-center gap-0.5 bg-[#0E1013] border border-[#252830] rounded p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onChangeKeyboardMode('piano')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                keyboardMode === 'piano'
                  ? 'bg-[#252A34] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Piano
            </button>
            <button
              type="button"
              onClick={() => onChangeKeyboardMode('chordScale')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                keyboardMode === 'chordScale'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Chord Scale
            </button>
          </div>

          {keyboardMode === 'chordScale' ? (
            <span className="text-xs text-zinc-300 truncate">
              {currentChordSymbol && (
                <>
                  <strong className="font-mono text-amber-300 font-semibold">
                    {currentChordSymbol}
                  </strong>
                  <span className="text-zinc-500 mx-1.5">→</span>
                </>
              )}
              <span className="text-zinc-200 font-medium">
                {chordScale.scaleLabel}
              </span>
              <span className="hidden xl:inline text-zinc-500">
                {' '}· {scaleMidiNotes.length} scale keys · Target {targetTrackName}
              </span>
            </span>
          ) : (
            <>
              <span className="text-xs text-zinc-400 whitespace-nowrap">
                Target: <strong className="text-zinc-200 font-medium">{targetTrackName}</strong>
              </span>
              <span className="hidden md:inline text-xs text-zinc-500 whitespace-nowrap">
                QWERTY: A–L keys
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Octave Control */}
          <div className="flex items-center gap-1 bg-[#0E1013] border border-[#252830] rounded px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => onChangeBaseOctave(Math.max(1, baseOctave - 1))}
              className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              aria-label="Octave Down"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11px] text-zinc-200 px-1 tabular-nums whitespace-nowrap">
              Oct {baseOctave}
            </span>
            <button
              type="button"
              onClick={() => onChangeBaseOctave(Math.min(5, baseOctave + 1))}
              className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              aria-label="Octave Up"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Velocity */}
          <div className="flex items-center gap-1.5 bg-[#0E1013] border border-[#252830] rounded px-2.5 py-1">
            <span className="text-[11px] text-zinc-400">Vel</span>
            <input
              type="range"
              min={25}
              max={127}
              value={velocity}
              onChange={(e) => onChangeVelocity(Number(e.target.value))}
              aria-label="Keyboard velocity"
              className="studio-slider w-16"
            />
            <span className="font-mono text-[11px] text-zinc-200 w-6 text-right tabular-nums">
              {velocity}
            </span>
          </div>

          {/* Sustain */}
          <button
            type="button"
            onClick={onToggleSustain}
            className={`px-2.5 py-1 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              sustain
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                : 'bg-[#0E1013] border-[#252830] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sustain
          </button>

          {/* Key Labels */}
          <div className="flex items-center gap-0.5 bg-[#0E1013] border border-[#252830] rounded p-0.5">
            {(['both', 'notes', 'off'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLabelMode(mode)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize cursor-pointer whitespace-nowrap ${
                  labelMode === mode
                    ? 'bg-[#252A34] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {mode === 'both' ? 'Keys' : mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Keyboard Keys Surface */}
      {keyboardMode === 'chordScale' ? (
        <div className="relative h-[116px] w-full bg-[#0A0C0F] border border-[#252830] rounded-md overflow-hidden touch-none flex">
          {scaleMidiNotes.map((midi, idx) => {
            const pc = ((midi % 12) + 12) % 12;
            const isActive = activeNotes.has(midi);
            const isRoot = pc === chordScale.rootPc;
            const isChordTone = chordScale.chordTonePcs.includes(pc);
            const qwertyKey = SCALE_QWERTY_KEYS[idx]?.toUpperCase();
            const noteName = midiToNoteName(midi, preferFlat);

            return (
              <button
                key={midi}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleKeyDown(e, midi);
                }}
                onPointerEnter={(e) => handleKeyEnter(e, midi)}
                className={`relative flex-1 h-full border-r border-[#1F232B] last:border-r-0 flex flex-col justify-between items-center py-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-400 text-zinc-950'
                    : isRoot
                      ? 'bg-[#252017] hover:bg-[#31291D] text-amber-200'
                      : isChordTone
                        ? 'bg-[#1D212B] hover:bg-[#272C39] text-zinc-100'
                        : 'bg-[#13161C] hover:bg-[#1B1F27] text-zinc-400'
                }`}
              >
                {/* Top Role Accent Bar */}
                <span
                  className={`w-6 h-1 rounded-full ${
                    isActive
                      ? 'bg-zinc-950/60'
                      : isRoot
                        ? 'bg-amber-400'
                        : isChordTone
                          ? 'bg-amber-300/45'
                          : 'bg-zinc-700/60'
                  }`}
                />

                {/* Key Labels */}
                {labelMode !== 'off' ? (
                  <div className="flex flex-col items-center gap-0.5 leading-tight">
                    {labelMode === 'both' && qwertyKey && (
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          isActive
                            ? 'text-zinc-900'
                            : isRoot
                              ? 'text-amber-300/80'
                              : 'text-zinc-500'
                        }`}
                      >
                        {qwertyKey}
                      </span>
                    )}
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {noteName}
                    </span>
                    <span
                      className={`text-[9px] font-medium uppercase tracking-wider ${
                        isActive
                          ? 'text-zinc-900/80'
                          : isRoot
                            ? 'text-amber-300'
                            : isChordTone
                              ? 'text-zinc-400'
                              : 'text-zinc-600'
                      }`}
                    >
                      {isRoot ? 'Root' : isChordTone ? 'Chord' : 'Scale'}
                    </span>
                  </div>
                ) : (
                  <span />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="relative h-[116px] w-full bg-[#0A0C0F] border border-[#252830] rounded-md overflow-hidden touch-none">
          {/* White Keys */}
          <div className="flex h-full w-full">
            {whiteKeys.map(({ midi }) => {
              const isActive = activeNotes.has(midi);
              const inScale = isNoteInScale(midi, rootNote, scaleMode);
              const qwerty = MIDI_TO_QWERTY_LABEL[midi - startMidi];
              const noteName = midiToNoteName(midi, preferFlat);

              return (
                <button
                  key={midi}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleKeyDown(e, midi);
                  }}
                  onPointerEnter={(e) => handleKeyEnter(e, midi)}
                  className={`relative flex-1 h-full border-r border-[#1F232B] last:border-r-0 flex flex-col justify-end items-center pb-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-[#E6E8EC] hover:bg-[#F3F4F6] text-zinc-700'
                  }`}
                >
                  {inScale && !isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/60 mb-1" />
                  )}
                  {labelMode !== 'off' && (
                    <div className="flex flex-col items-center leading-tight">
                      {labelMode === 'both' && qwerty && (
                        <span className="font-mono text-[9px] font-bold text-zinc-500">
                          {qwerty}
                        </span>
                      )}
                      <span className="font-mono text-[10px] font-medium">
                        {noteName}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Black Keys */}
          {blackKeys.map(({ midi, leftPercent }) => {
            const isActive = activeNotes.has(midi);
            const qwerty = MIDI_TO_QWERTY_LABEL[midi - startMidi];
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  handleKeyDown(e, midi);
                }}
                onPointerEnter={(e) => handleKeyEnter(e, midi)}
                style={{
                  left: `${leftPercent}%`,
                  width: `${blackKeyWidthPct}%`,
                }}
                className={`absolute top-0 h-[62%] rounded-b-sm border border-[#0B0D10] flex flex-col justify-end items-center pb-1.5 z-10 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-500 text-zinc-950 shadow-inner'
                    : 'bg-[#1B1E25] hover:bg-[#272B35] text-zinc-400 shadow-md'
                }`}
              >
                {labelMode === 'both' && qwerty && (
                  <span className="font-mono text-[9px] font-semibold">
                    {qwerty}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

