import React from 'react';
import { ArrowUpRight, Music2, Sparkles } from 'lucide-react';
import { ArpConfig, ArpDirection, ArpRate } from '../types/music';
import { BarChordSegment, midiToNoteName } from '../utils/musicTheory';

interface SelectedChordInfo {
  symbol: string;
  midiNotes: number[];
}

interface ArpeggiatorPanelProps {
  arp: ArpConfig;
  disabled: boolean;
  latchedNotes: number[];
  barProgression: BarChordSegment[] | null;
  selectedChord: SelectedChordInfo;
  activeBarHasNotes: boolean;
  onChangeArp: (patch: Partial<ArpConfig>) => void;
  onClearLatch: () => void;
  onLoadSelectedChord: () => void;
  onLoadBarNotes: () => void;
  onStampArpToBar: () => void;
}

const DIRECTIONS: { id: ArpDirection; label: string }[] = [
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'updown', label: 'Up/Dn' },
  { id: 'order', label: 'Order' },
  { id: 'random', label: 'Rand' },
];

const RATES: ArpRate[] = ['1/4', '1/8', '1/16', '1/32', '1/8T'];

export const ArpeggiatorPanel: React.FC<ArpeggiatorPanelProps> = ({
  arp,
  disabled,
  latchedNotes,
  barProgression,
  selectedChord,
  activeBarHasNotes,
  onChangeArp,
  onClearLatch,
  onLoadSelectedChord,
  onLoadBarNotes,
  onStampArpToBar,
}) => {
  const hasActiveInput =
    latchedNotes.length > 0 || (barProgression !== null && barProgression.length > 0);

  return (
    <div className="border-b border-[#252830] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Arpeggiator
          </h3>
          {barProgression && barProgression.length > 0 ? (
            <span
              className="font-mono text-[10px] text-emerald-300 truncate"
              title={barProgression
                .map(
                  (seg) =>
                    `${seg.symbol} (${seg.midiNotes.map((n) => midiToNoteName(n)).join(' ')})`
                )
                .join(' → ')}
            >
              {barProgression.map((seg) => seg.symbol).join(' → ')}
            </span>
          ) : latchedNotes.length > 0 ? (
            <span
              className="font-mono text-[10px] text-amber-300 truncate"
              title={latchedNotes.map((n) => midiToNoteName(n)).join(' ')}
            >
              {latchedNotes.map((n) => midiToNoteName(n)).join(' ')}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChangeArp({ latch: !arp.latch })}
            className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
              arp.latch
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-200'
                : 'bg-[#171A20] border-[#262A33] text-zinc-400 hover:text-zinc-200'
            }`}
            title="Hold held notes after releasing keys"
          >
            Hold
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => onChangeArp({ enabled: !arp.enabled })}
            className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-40 ${
              arp.enabled
                ? 'bg-amber-500 border-amber-400 text-zinc-950'
                : 'bg-[#171A20] border-[#282C35] text-zinc-300 hover:bg-[#20242D]'
            }`}
          >
            {arp.enabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Direction */}
      <div className="grid grid-cols-5 gap-1 bg-[#0C0E11] p-1 rounded border border-[#22252E]">
        {DIRECTIONS.map((dir) => (
          <button
            key={dir.id}
            type="button"
            disabled={disabled}
            onClick={() => onChangeArp({ direction: dir.id })}
            className={`py-1 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
              arp.direction === dir.id
                ? 'bg-[#252A35] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {dir.label}
          </button>
        ))}
      </div>

      {/* Rate */}
      <div className="flex items-center gap-1.5">
        <span className="text-[11px] text-zinc-400 w-9 shrink-0">Rate</span>
        <div className="grid grid-cols-5 flex-1 gap-1 bg-[#0C0E11] p-0.5 rounded border border-[#22252E]">
          {RATES.map((rate) => (
            <button
              key={rate}
              type="button"
              disabled={disabled}
              onClick={() => onChangeArp({ rate })}
              className={`py-1 rounded text-[10px] font-mono transition-colors cursor-pointer disabled:opacity-40 ${
                arp.rate === rate
                  ? 'bg-amber-500/20 text-amber-300 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {rate}
            </button>
          ))}
        </div>
      </div>

      {/* Octaves & Gate */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-zinc-400">Octaves</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {arp.octaves}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1 bg-[#0C0E11] p-0.5 rounded border border-[#22252E]">
            {[1, 2, 3, 4].map((oct) => (
              <button
                key={oct}
                type="button"
                disabled={disabled}
                onClick={() => onChangeArp({ octaves: oct })}
                className={`py-0.5 rounded text-[11px] font-mono cursor-pointer disabled:opacity-40 ${
                  arp.octaves === oct
                    ? 'bg-[#252A35] text-zinc-100 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {oct}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1.5">
            <span className="text-zinc-400">Gate</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {Math.round(arp.gate * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={15}
            max={100}
            step={5}
            disabled={disabled}
            value={Math.round(arp.gate * 100)}
            onChange={(e) => onChangeArp({ gate: Number(e.target.value) / 100 })}
            aria-label="Arpeggiator gate length"
            className="studio-slider w-full"
          />
        </div>
      </div>

      {/* Load Notes from Selected Chord or Active Bar */}
      <div className="flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          disabled={disabled || selectedChord.midiNotes.length === 0}
          onClick={onLoadSelectedChord}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border border-[#2A2F3A] bg-[#181B22] hover:bg-[#222630] text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap min-w-0"
          title={`Load notes from selected chord ${selectedChord.symbol} (${selectedChord.midiNotes.map((n) => midiToNoteName(n)).join(' ')})`}
        >
          <ArrowUpRight className="w-3 h-3 text-sky-400 shrink-0" />
          <span className="truncate">Get {selectedChord.symbol} Chord</span>
        </button>

        <button
          type="button"
          disabled={disabled || !activeBarHasNotes}
          onClick={onLoadBarNotes}
          className="flex items-center justify-center gap-1 py-1.5 px-2.5 rounded border border-[#2A2F3A] bg-[#181B22] hover:bg-[#222630] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          title="Load notes from the current bar of this track into the arpeggiator"
        >
          <Music2 className="w-3 h-3 text-emerald-400 shrink-0" />
          <span>From Bar</span>
        </button>
      </div>

      {/* Stamp / Clear Latch */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled || !hasActiveInput}
          onClick={onStampArpToBar}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded border border-[#2A2F3A] bg-[#181B22] hover:bg-[#222630] text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          title="Write held arp notes or chord changes into the active bar"
        >
          <Sparkles className="w-3 h-3 text-amber-400" />
          <span>Stamp Arp to Bar</span>
        </button>

        {hasActiveInput && (
          <button
            type="button"
            onClick={onClearLatch}
            className="px-2.5 py-1.5 rounded border border-[#2A2F3A] bg-[#181B22] hover:bg-[#222630] text-[11px] text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            Release
          </button>
        )}
      </div>
    </div>
  );
};
