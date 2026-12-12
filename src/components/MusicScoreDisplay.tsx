import React, { useMemo, useState } from 'react';
import { NoteEvent, ProjectState } from '../types/music';
import {
  detectChordFromMidiNotes,
  midiToNoteName,
  midiToStaffPosition,
  NOTE_NAMES_SHARP,
  SCALE_DEFINITIONS,
} from '../utils/musicTheory';

interface MusicScoreDisplayProps {
  project: ProjectState;
  currentStep: number;
  activeBar: number;
  isPlaying: boolean;
  liveActiveNotes: number[];
}

export const MusicScoreDisplay: React.FC<MusicScoreDisplayProps> = ({
  project,
  currentStep,
  activeBar,
  isPlaying,
  liveActiveNotes,
}) => {
  const [scope, setScope] = useState<'all' | 'selected'>('all');

  const selectedTrack =
    project.tracks.find((t) => t.id === project.selectedTrackId) ||
    project.tracks[0];

  const totalSteps = project.bars * 16;
  const preferFlat = [5, 10, 3, 8, 1].includes(project.rootNote);

  const visibleTracks = useMemo(() => {
    const melodic = project.tracks.filter((t) => t.type === 'synth' && !t.muted);
    if (scope === 'selected' && selectedTrack?.type === 'synth') {
      return [selectedTrack];
    }
    return melodic;
  }, [project.tracks, scope, selectedTrack]);

  // SVG layout coordinates
  const svgWidth = 860;
  const svgHeight = 176;
  const leftMargin = 62;
  const rightMargin = 20;
  const usableWidth = svgWidth - leftMargin - rightMargin;
  const stepWidth = usableWidth / totalSteps;

  // Treble staff lines: E4(30), G4(32), B4(34), D5(36), F5(38) -> 6px per diatonic step (3px half-space)
  // Let's map diatonicStep -> Y coordinate:
  // Treble center B4 (step 34) at y = 48. Each diatonic step = 4.5px -> F5(38)=30, E4(30)=66
  // Bass center D3 (step 22) at y = 128. Each diatonic step = 4.5px -> A3(26)=110, G2(18)=146
  const stepSpacing = 4.5;
  const trebleRefStep = 34; // B4
  const trebleRefY = 48;
  const bassRefStep = 22; // D3
  const bassRefY = 126;

  const getNoteY = (diatonicStep: number, clef: 'treble' | 'bass') => {
    if (clef === 'treble') {
      return trebleRefY - (diatonicStep - trebleRefStep) * stepSpacing;
    }
    return bassRefY - (diatonicStep - bassRefStep) * stepSpacing;
  };

  const trebleLines = [30, 32, 34, 36, 38];
  const bassLines = [18, 20, 22, 24, 26];

  const playheadX = leftMargin + currentStep * stepWidth;

  // Detect chord for every beat across all bars
  const beatChords = useMemo(() => {
    const totalBeats = project.bars * 4;
    return Array.from({ length: totalBeats }).map((_, beatIdx) => {
      const beatStart = beatIdx * 4;
      const beatEnd = beatStart + 4;
      const onDownbeat: number[] = [];
      const inBeatWindow: number[] = [];

      for (const trk of visibleTracks) {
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
      return detectChordFromMidiNotes(source, preferFlat);
    });
  }, [project.bars, visibleTracks, preferFlat]);

  const currentBeatIdx = isPlaying
    ? Math.floor(currentStep / 4)
    : activeBar * 4;

  const displayBarNum = Math.floor(currentBeatIdx / 4) + 1;
  const displayBeatNum = (currentBeatIdx % 4) + 1;

  // Current bar & beat chord (live played notes take priority if >= 2 notes held)
  const currentChord = useMemo(() => {
    if (liveActiveNotes.length >= 2) {
      return detectChordFromMidiNotes(liveActiveNotes, preferFlat);
    }
    if (isPlaying) {
      const atStep: number[] = [];
      for (const trk of visibleTracks) {
        for (const n of trk.notes) {
          if (currentStep >= n.step && currentStep < n.step + n.durationSteps) {
            atStep.push(n.midi);
          }
        }
      }
      if (atStep.length >= 2) {
        return detectChordFromMidiNotes(atStep, preferFlat);
      }
    }
    return beatChords[currentBeatIdx] || null;
  }, [
    liveActiveNotes,
    isPlaying,
    visibleTracks,
    currentStep,
    beatChords,
    currentBeatIdx,
    preferFlat,
  ]);

  const activeNoteLabels = useMemo(() => {
    const set = new Set<number>(liveActiveNotes);
    if (isPlaying) {
      for (const trk of visibleTracks) {
        for (const n of trk.notes) {
          if (currentStep >= n.step && currentStep < n.step + n.durationSteps) {
            set.add(n.midi);
          }
        }
      }
    }
    return Array.from(set)
      .sort((a, b) => a - b)
      .slice(0, 6)
      .map((m) => midiToNoteName(m, preferFlat));
  }, [liveActiveNotes, isPlaying, visibleTracks, currentStep, preferFlat]);

  const keyLabel = `${NOTE_NAMES_SHARP[project.rootNote]} ${SCALE_DEFINITIONS[project.scaleMode].label}`;

  return (
    <section className="border-b border-[#252830] bg-[#121418] px-4 py-2.5">
      <div className="flex items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Score Notation
          </h2>
          <span className="text-xs text-zinc-400 truncate hidden sm:inline">
            {keyLabel} · {project.bars} {project.bars === 1 ? 'Bar' : 'Bars'}
          </span>
          <span className="h-3.5 w-px bg-[#2A2D36] shrink-0 hidden sm:inline-block" aria-hidden="true" />
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-mono text-[11px] text-zinc-400 whitespace-nowrap tabular-nums">
              {liveActiveNotes.length >= 2
                ? 'Live'
                : `Bar ${displayBarNum} · Beat ${displayBeatNum}`}
            </span>
            <span className="font-mono text-xs font-bold text-amber-300 whitespace-nowrap">
              {currentChord ? currentChord.symbol : '—'}
            </span>
            {currentChord && (
              <span className="text-[11px] text-zinc-400 truncate hidden md:inline">
                {currentChord.qualityLabel}
              </span>
            )}
          </div>
          {activeNoteLabels.length > 0 && (
            <span className="font-mono text-[11px] text-zinc-400 truncate hidden xl:inline">
              ({activeNoteLabels.join(' ')})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#23262F] rounded p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'all'
                ? 'bg-[#232731] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Synths
          </button>
          <button
            type="button"
            onClick={() => setScope('selected')}
            className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'selected'
                ? 'bg-[#232731] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Selected Track
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto bg-[#0C0E11] border border-[#21242D] rounded-md">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-[156px] min-w-[640px] select-none"
          role="img"
          aria-label="Live Grand Staff Musical Score"
        >
          {/* Grand Staff Brace */}
          <line
            x1={12}
            y1={getNoteY(38, 'treble')}
            x2={12}
            y2={getNoteY(18, 'bass')}
            stroke="#525866"
            strokeWidth={2}
          />
          <line
            x1={leftMargin - 8}
            y1={getNoteY(38, 'treble')}
            x2={leftMargin - 8}
            y2={getNoteY(18, 'bass')}
            stroke="#3A3F4B"
            strokeWidth={1}
          />

          {/* Treble Clef & Bass Clef Labels / Glyphs */}
          <text
            x={20}
            y={60}
            fill="#A1A8B8"
            fontSize="36"
            fontFamily="Georgia, serif"
          >
            𝄞
          </text>
          <text
            x={20}
            y={136}
            fill="#A1A8B8"
            fontSize="30"
            fontFamily="Georgia, serif"
          >
            𝄢
          </text>

          {/* Time Signature 4/4 */}
          <text
            x={44}
            y={46}
            fill="#8E95A5"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            4
          </text>
          <text
            x={44}
            y={62}
            fill="#8E95A5"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            4
          </text>
          <text
            x={44}
            y={124}
            fill="#8E95A5"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            4
          </text>
          <text
            x={44}
            y={140}
            fill="#8E95A5"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            4
          </text>

          {/* Treble 5 Staff Lines */}
          {trebleLines.map((step) => {
            const y = getNoteY(step, 'treble');
            return (
              <line
                key={`t-${step}`}
                x1={leftMargin - 8}
                y1={y}
                x2={svgWidth - rightMargin}
                y2={y}
                stroke="#272B35"
                strokeWidth={1}
              />
            );
          })}

          {/* Bass 5 Staff Lines */}
          {bassLines.map((step) => {
            const y = getNoteY(step, 'bass');
            return (
              <line
                key={`b-${step}`}
                x1={leftMargin - 8}
                y1={y}
                x2={svgWidth - rightMargin}
                y2={y}
                stroke="#272B35"
                strokeWidth={1}
              />
            );
          })}

          {/* Beat & Bar Lines */}
          {Array.from({ length: project.bars + 1 }).map((_, barIdx) => {
            const x = leftMargin + barIdx * 16 * stepWidth;
            return (
              <g key={`bar-${barIdx}`}>
                <line
                  x1={x}
                  y1={getNoteY(38, 'treble')}
                  x2={x}
                  y2={getNoteY(18, 'bass')}
                  stroke={barIdx === project.bars ? '#525866' : '#353A46'}
                  strokeWidth={barIdx === project.bars ? 2 : 1.2}
                />
                {barIdx < project.bars && (
                  <text
                    x={x + 4}
                    y={15}
                    fill="#687082"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    Bar {barIdx + 1}
                  </text>
                )}
              </g>
            );
          })}

          {/* Subtle Quarter Beat Subdivisions + Detected Beat Chord Symbols */}
          {Array.from({ length: project.bars * 4 }).map((_, beatIdx) => {
            const x = leftMargin + beatIdx * 4 * stepWidth;
            const chord = beatChords[beatIdx];
            const prevChord = beatIdx > 0 ? beatChords[beatIdx - 1] : null;
            const isBeatStartChanged =
              chord &&
              chord.isChord &&
              (beatIdx % 4 === 0 || !prevChord || prevChord.symbol !== chord.symbol);
            const isActiveBeat = currentBeatIdx === beatIdx;

            return (
              <g key={`beat-${beatIdx}`}>
                {beatIdx % 4 !== 0 && (
                  <line
                    x1={x}
                    y1={getNoteY(38, 'treble')}
                    x2={x}
                    y2={getNoteY(18, 'bass')}
                    stroke="#181B22"
                    strokeDasharray="2 3"
                    strokeWidth={1}
                  />
                )}
                {isBeatStartChanged && (
                  <text
                    x={x + 4}
                    y={24}
                    fill={isActiveBeat ? '#FBBF24' : '#A1A8B8'}
                    fontSize="10.5"
                    fontWeight={isActiveBeat ? '700' : '600'}
                    fontFamily="var(--font-mono)"
                  >
                    {chord.symbol}
                  </text>
                )}
              </g>
            );
          })}

          {/* Sequenced Notes */}
          {visibleTracks.map((trk) =>
            trk.notes
              .filter((n: NoteEvent) => n.step < totalSteps)
              .map((note: NoteEvent) => {
                const pos = midiToStaffPosition(note.midi, preferFlat);
                const x = leftMargin + note.step * stepWidth + stepWidth * 0.45;
                const y = getNoteY(pos.diatonicStep, pos.clef);
                const isActive =
                  isPlaying &&
                  currentStep >= note.step &&
                  currentStep < note.step + note.durationSteps;

                const durWidth = Math.max(
                  4,
                  Math.min(note.durationSteps, totalSteps - note.step) * stepWidth - 4
                );

                // Ledger lines if outside staff
                const ledgers: number[] = [];
                if (pos.clef === 'treble') {
                  if (pos.diatonicStep <= 28) {
                    for (let s = 28; s >= pos.diatonicStep; s -= 2) ledgers.push(s);
                  } else if (pos.diatonicStep >= 40) {
                    for (let s = 40; s <= pos.diatonicStep; s += 2) ledgers.push(s);
                  }
                } else {
                  if (pos.diatonicStep >= 28) {
                    for (let s = 28; s <= pos.diatonicStep; s += 2) ledgers.push(s);
                  } else if (pos.diatonicStep <= 16) {
                    for (let s = 16; s >= pos.diatonicStep; s -= 2) ledgers.push(s);
                  }
                }

                const stemUp =
                  pos.clef === 'treble'
                    ? pos.diatonicStep < 34
                    : pos.diatonicStep < 22;

                return (
                  <g key={`${trk.id}-${note.id}`}>
                    {/* Duration tie bar */}
                    {note.durationSteps > 1 && (
                      <rect
                        x={x}
                        y={y - 1.5}
                        width={durWidth}
                        height={3}
                        rx={1.5}
                        fill={trk.color}
                        opacity={isActive ? 0.65 : 0.25}
                      />
                    )}

                    {/* Ledger lines */}
                    {ledgers.map((lStep) => {
                      const ly = getNoteY(lStep, pos.clef);
                      return (
                        <line
                          key={`led-${lStep}`}
                          x1={x - 7}
                          y1={ly}
                          x2={x + 7}
                          y2={ly}
                          stroke="#525866"
                          strokeWidth={1}
                        />
                      );
                    })}

                    {/* Accidental */}
                    {pos.accidental && (
                      <text
                        x={x - 11}
                        y={y + 3.5}
                        fill={isActive ? '#FBBF24' : '#9CA3AF'}
                        fontSize="11"
                        fontWeight="600"
                      >
                        {pos.accidental === 'sharp' ? '♯' : '♭'}
                      </text>
                    )}

                    {/* Note Stem */}
                    {note.durationSteps < 16 && (
                      <line
                        x1={stemUp ? x + 4.2 : x - 4.2}
                        y1={y}
                        x2={stemUp ? x + 4.2 : x - 4.2}
                        y2={stemUp ? y - 19 : y + 19}
                        stroke={isActive ? '#FDE68A' : trk.color}
                        strokeWidth={1.3}
                        opacity={isActive ? 1 : 0.85}
                      />
                    )}

                    {/* Notehead */}
                    <ellipse
                      cx={x}
                      cy={y}
                      rx={4.8}
                      ry={3.4}
                      transform={`rotate(-18 ${x} ${y})`}
                      fill={
                        note.durationSteps >= 8
                          ? 'transparent'
                          : isActive
                            ? '#FDE68A'
                            : trk.color
                      }
                      stroke={isActive ? '#FDE68A' : trk.color}
                      strokeWidth={1.6}
                    />
                  </g>
                );
              })
          )}

          {/* Live Played Notes Overlay (right edge indicator on staff) */}
          {liveActiveNotes.map((midi) => {
            const pos = midiToStaffPosition(midi, preferFlat);
            const x = isPlaying ? playheadX + 6 : leftMargin + 14;
            const y = getNoteY(pos.diatonicStep, pos.clef);
            return (
              <g key={`live-${midi}`}>
                <ellipse
                  cx={x}
                  cy={y}
                  rx={5.2}
                  ry={3.7}
                  transform={`rotate(-18 ${x} ${y})`}
                  fill="#F59E0B"
                  stroke="#FEF3C7"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          {/* Playhead Cursor */}
          {isPlaying && (
            <line
              x1={playheadX}
              y1={18}
              x2={playheadX}
              y2={svgHeight - 10}
              stroke="#F59E0B"
              strokeWidth={1.5}
              opacity={0.9}
            />
          )}
        </svg>
      </div>
    </section>
  );
};
