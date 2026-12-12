import React, { useState } from 'react';
import { ClipboardPaste, Copy, Trash2, Volume2, VolumeX } from 'lucide-react';
import { createEmptyDrumPattern, DRUM_PADS } from '../data/presets';
import { BarClipboard, BarsCount, DrumPadId, DrumPattern, Track } from '../types/music';

interface DrumMachineProps {
  track: Track;
  bars: BarsCount;
  currentStep: number;
  isPlaying: boolean;
  activeBar: number;
  activePadFlash: Record<DrumPadId, number>;
  clipboard: BarClipboard | null;
  onChangeActiveBar: (bar: number) => void;
  onTriggerPad: (padId: DrumPadId, velocity: number) => void;
  onUpdateTrack: (updater: (track: Track) => Track) => void;
  onCopyBar: () => void;
  onPasteBar: () => void;
}

export const DrumMachine: React.FC<DrumMachineProps> = ({
  track,
  bars,
  currentStep,
  isPlaying,
  activeBar,
  activePadFlash,
  clipboard,
  onChangeActiveBar,
  onTriggerPad,
  onUpdateTrack,
  onCopyBar,
  onPasteBar,
}) => {
  const [lastVelocity, setLastVelocity] = useState<number>(110);

  const barStartStep = activeBar * 16;
  const barEndStep = barStartStep + 16;

  const localPlayStep =
    isPlaying && currentStep >= barStartStep && currentStep < barEndStep
      ? currentStep - barStartStep
      : -1;

  const handlePadPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    padId: DrumPadId
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    // Vertical tap position controls velocity: top = softer (75), bottom = punchy (127)
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const velocity = Math.round(75 + relY * 52);
    setLastVelocity(velocity);
    onTriggerPad(padId, velocity);
  };

  const toggleStep = (padId: DrumPadId, localStep: number) => {
    const absStep = barStartStep + localStep;
    onUpdateTrack((t) => {
      const currentArr = [...(t.drumPattern[padId] || new Array(64).fill(0))];
      currentArr[absStep] = currentArr[absStep] > 0 ? 0 : 112;
      return {
        ...t,
        drumPattern: {
          ...t.drumPattern,
          [padId]: currentArr,
        },
      };
    });
  };

  const clearBar = () => {
    onUpdateTrack((t) => {
      const nextPattern: DrumPattern = { ...t.drumPattern };
      for (const pad of DRUM_PADS) {
        const arr = [...(nextPattern[pad.id] || new Array(64).fill(0))];
        for (let s = barStartStep; s < barEndStep; s++) {
          arr[s] = 0;
        }
        nextPattern[pad.id] = arr;
      }
      return { ...t, drumPattern: nextPattern };
    });
  };

  const applyDrumPreset = (style: 'four' | 'break' | 'trap') => {
    onUpdateTrack((t) => {
      const nextPattern: DrumPattern = {
        ...createEmptyDrumPattern(64),
        ...t.drumPattern,
      };

      const setBarSteps = (pad: DrumPadId, hits: Record<number, number>) => {
        const arr = [...(nextPattern[pad] || new Array(64).fill(0))];
        for (let s = barStartStep; s < barEndStep; s++) {
          arr[s] = 0;
        }
        for (const [k, v] of Object.entries(hits)) {
          arr[barStartStep + Number(k)] = v;
        }
        nextPattern[pad] = arr;
      };

      if (style === 'four') {
        setBarSteps('kick', { 0: 120, 4: 118, 8: 120, 12: 118 });
        setBarSteps('snare', { 4: 105, 12: 108 });
        setBarSteps('clap', { 4: 96, 12: 96 });
        setBarSteps('closedHat', { 2: 100, 6: 100, 10: 100, 14: 100 });
        setBarSteps('openHat', { 14: 80 });
        setBarSteps('rim', {});
        setBarSteps('tomLow', {});
      } else if (style === 'break') {
        setBarSteps('kick', { 0: 122, 6: 100, 10: 115 });
        setBarSteps('snare', { 4: 114, 7: 70, 9: 65, 12: 118 });
        setBarSteps('closedHat', { 0: 90, 2: 80, 4: 90, 6: 80, 8: 90, 10: 80, 12: 90, 14: 85 });
        setBarSteps('openHat', { 14: 82 });
        setBarSteps('clap', {});
        setBarSteps('tomLow', { 15: 95 });
      } else if (style === 'trap') {
        setBarSteps('kick', { 0: 124, 3: 105, 10: 118 });
        setBarSteps('snare', { 8: 118 });
        setBarSteps('clap', { 8: 102 });
        setBarSteps('closedHat', {
          0: 95, 2: 85, 4: 95, 6: 85, 7: 78, 8: 95, 10: 85, 11: 80, 12: 95, 13: 85, 14: 80, 15: 75,
        });
        setBarSteps('rim', { 3: 84, 14: 88 });
      }

      return { ...t, drumPattern: nextPattern };
    });
  };

  return (
    <section className="flex flex-col flex-1 min-h-0 bg-[#111317] px-4 py-3 gap-3 overflow-y-auto">
      {/* Header & Pattern Tools */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h3 className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Drum Machine
          </h3>
          <div className="flex items-center gap-1 bg-[#0C0E11] border border-[#23262F] rounded p-0.5">
            {Array.from({ length: bars }).map((_, bIdx) => (
              <button
                key={bIdx}
                type="button"
                onClick={() => onChangeActiveBar(bIdx)}
                className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                  activeBar === bIdx
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Bar {bIdx + 1}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-zinc-400 hidden sm:inline tabular-nums">
            Pad Vel: {lastVelocity} · Keys 1–8
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1F232C] text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap"
            title={`Copy Bar ${activeBar + 1} drum pattern (Ctrl/Cmd+C)`}
          >
            <Copy className="w-3 h-3 text-emerald-400" />
            <span>Copy Bar</span>
          </button>
          <button
            type="button"
            disabled={!clipboard || clipboard.type !== 'drums'}
            onClick={onPasteBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1F232C] text-[11px] text-zinc-200 cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed"
            title={
              clipboard?.type === 'drums'
                ? `Paste Bar ${clipboard.sourceBar + 1} from ${clipboard.sourceTrackName} into Bar ${activeBar + 1} (Ctrl/Cmd+V)`
                : 'Copy a drum bar first'
            }
          >
            <ClipboardPaste className="w-3 h-3 text-sky-400" />
            <span>
              {clipboard?.type === 'drums'
                ? `Paste (B${clipboard.sourceBar + 1})`
                : 'Paste Bar'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => applyDrumPreset('four')}
            className="px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1F232C] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            4-on-Floor
          </button>
          <button
            type="button"
            onClick={() => applyDrumPreset('break')}
            className="px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1F232C] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            Breakbeat
          </button>
          <button
            type="button"
            onClick={() => applyDrumPreset('trap')}
            className="px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-[#1F232C] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            Half-Time
          </button>
          <button
            type="button"
            onClick={clearBar}
            className="flex items-center gap-1 px-2 py-1 rounded border border-[#252830] bg-[#171A20] hover:bg-red-950/40 text-[11px] text-zinc-300 hover:text-red-200 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* 8 Velocity-Sensitive Touch Pads */}
      <div className="grid grid-cols-4 gap-2.5">
        {DRUM_PADS.map((pad) => {
          const isFlashing = (activePadFlash[pad.id] || 0) > 0;
          const isMuted = track.drumPadMutes[pad.id];
          return (
            <button
              key={pad.id}
              type="button"
              onPointerDown={(e) => handlePadPointerDown(e, pad.id)}
              className={`relative flex flex-col justify-between p-2.5 h-[66px] rounded-md border text-left select-none touch-none transition-colors duration-75 cursor-pointer ${
                isFlashing
                  ? 'bg-[#222630]'
                  : 'bg-[#171A20] hover:bg-[#1D2028]'
              } ${isMuted ? 'opacity-50' : ''}`}
              style={{
                borderColor: isFlashing ? pad.accentColor : '#282C36',
                boxShadow: isFlashing
                  ? `inset 0 0 18px ${pad.accentColor}35`
                  : undefined,
              }}
            >
              <div className="flex items-center justify-between w-full">
                <span className="text-xs font-semibold text-zinc-100">
                  {pad.label}
                </span>
                <span
                  className="w-2 h-2 rounded-xs transition-opacity"
                  style={{
                    backgroundColor: pad.accentColor,
                    opacity: isFlashing ? 1 : 0.35,
                  }}
                />
              </div>
              <div className="flex items-center justify-between w-full text-[10px] font-mono text-zinc-400">
                <span>Key {pad.shortcut}</span>
                <span>{pad.shortLabel}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 16-Step Drum Pattern Grid */}
      <div className="border border-[#22252E] rounded bg-[#0C0E11] divide-y divide-[#171A20]">
        {DRUM_PADS.map((pad) => {
          const steps = track.drumPattern[pad.id] || [];
          const isMuted = track.drumPadMutes[pad.id];
          const padVol = track.drumPadVolumes[pad.id] ?? 0.8;

          return (
            <div
              key={pad.id}
              className="flex items-center h-7 px-2 gap-2"
            >
              {/* Pad Name + Mute + Level */}
              <div className="flex items-center gap-1.5 w-36 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrack((t) => ({
                      ...t,
                      drumPadMutes: {
                        ...t.drumPadMutes,
                        [pad.id]: !t.drumPadMutes[pad.id],
                      },
                    }))
                  }
                  className={`p-0.5 rounded cursor-pointer ${
                    isMuted
                      ? 'text-red-400'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                  title={`Mute ${pad.label}`}
                >
                  {isMuted ? (
                    <VolumeX className="w-3 h-3" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                </button>
                <span className="text-[11px] font-medium text-zinc-200 w-16 truncate">
                  {pad.label}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(padVol * 100)}
                  onChange={(e) =>
                    onUpdateTrack((t) => ({
                      ...t,
                      drumPadVolumes: {
                        ...t.drumPadVolumes,
                        [pad.id]: Number(e.target.value) / 100,
                      },
                    }))
                  }
                  aria-label={`${pad.label} volume`}
                  className="studio-slider w-10"
                />
              </div>

              {/* 16 Steps */}
              <div className="grid grid-cols-16 flex-1 gap-1 h-5">
                {Array.from({ length: 16 }).map((_, s) => {
                  const absStep = barStartStep + s;
                  const active = (steps[absStep] || 0) > 0;
                  const isPlayhead = localPlayStep === s;
                  const isBeatGroup = Math.floor(s / 4) % 2 === 0;

                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleStep(pad.id, s)}
                      aria-label={`${pad.label} step ${s + 1}`}
                      className={`h-full rounded-[2px] border transition-colors cursor-pointer ${
                        active
                          ? 'border-transparent'
                          : isPlayhead
                            ? 'bg-amber-500/20 border-amber-500/40'
                            : isBeatGroup
                              ? 'bg-[#171A21] border-[#222630] hover:bg-[#222732]'
                              : 'bg-[#12151B] border-[#1D2028] hover:bg-[#1D212B]'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: pad.accentColor,
                              opacity: isPlayhead ? 1 : 0.85,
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
