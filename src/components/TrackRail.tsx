import React from 'react';
import { Drum, Piano, Plus, Trash2, Volume2 } from 'lucide-react';
import { DRUM_KITS, SYNTH_PRESETS } from '../data/presets';
import {
  DrumKitId,
  SynthParams,
  SynthPresetId,
  Track,
  WaveformType,
} from '../types/music';

interface TrackRailProps {
  tracks: Track[];
  selectedTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onAddSynthTrack: () => void;
  onAddDrumTrack: () => void;
  onDeleteTrack: (trackId: string) => void;
  onUpdateTrack: (trackId: string, updater: (track: Track) => Track) => void;
}

export const TrackRail: React.FC<TrackRailProps> = ({
  tracks,
  selectedTrackId,
  onSelectTrack,
  onAddSynthTrack,
  onAddDrumTrack,
  onDeleteTrack,
  onUpdateTrack,
}) => {
  const selectedTrack =
    tracks.find((t) => t.id === selectedTrackId) || tracks[0];

  const updateSynth = (patch: Partial<SynthParams>) => {
    if (!selectedTrack) return;
    onUpdateTrack(selectedTrack.id, (t) => ({
      ...t,
      synth: { ...t.synth, ...patch },
    }));
  };

  return (
    <aside className="flex flex-col bg-[#14161A] border-r border-[#252830] w-full lg:w-[272px] shrink-0 overflow-hidden">
      {/* Track List Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#252830]">
        <span className="text-xs font-semibold tracking-wide text-zinc-300">
          Tracks ({tracks.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onAddSynthTrack}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E222A] hover:bg-[#272C36] text-[11px] font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
            title="Add Synth Track"
          >
            <Plus className="w-3 h-3 text-amber-400" />
            <span>Synth</span>
          </button>
          <button
            type="button"
            onClick={onAddDrumTrack}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E222A] hover:bg-[#272C36] text-[11px] font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
            title="Add Drum Track"
          >
            <Plus className="w-3 h-3 text-emerald-400" />
            <span>Drums</span>
          </button>
        </div>
      </div>

      {/* Track Strip List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1E2128] max-h-[260px] lg:max-h-none">
        {tracks.map((track) => {
          const isSelected = track.id === selectedTrack?.id;
          const subLabel =
            track.type === 'drums'
              ? DRUM_KITS[track.drumKit].label
              : SYNTH_PRESETS[track.synth.presetId].label;

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track.id)}
              className={`px-3.5 py-2.5 cursor-pointer transition-colors ${
                isSelected
                  ? 'bg-[#1D2027]'
                  : 'bg-transparent hover:bg-[#181A20]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: track.color }}
                  />
                  {track.type === 'drums' ? (
                    <Drum className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  ) : (
                    <Piano className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  )}
                  <input
                    type="text"
                    value={track.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateTrack(track.id, (t) => ({
                        ...t,
                        name: e.target.value,
                      }))
                    }
                    aria-label={`Track name ${track.name}`}
                    className="bg-transparent text-xs font-semibold text-zinc-100 w-full min-w-0 outline-none focus:bg-[#111317] rounded px-1 -ml-1 truncate"
                  />
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTrack(track.id, (t) => ({
                        ...t,
                        muted: !t.muted,
                      }));
                    }}
                    className={`w-6 h-5 rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                      track.muted
                        ? 'bg-red-500/25 text-red-300 border border-red-500/40'
                        : 'bg-[#16181D] text-zinc-400 hover:text-zinc-200 border border-[#282C35]'
                    }`}
                    title="Mute Track"
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateTrack(track.id, (t) => ({
                        ...t,
                        solo: !t.solo,
                      }));
                    }}
                    className={`w-6 h-5 rounded text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                      track.solo
                        ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                        : 'bg-[#16181D] text-zinc-400 hover:text-zinc-200 border border-[#282C35]'
                    }`}
                    title="Solo Track"
                  >
                    S
                  </button>
                  {tracks.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTrack(track.id);
                      }}
                      className="w-5 h-5 flex items-center justify-center rounded text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                      title="Delete Track"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span className="text-[11px] text-zinc-400 truncate w-20 shrink-0">
                  {subLabel}
                </span>
                <Volume2 className="w-3 h-3 text-zinc-500 shrink-0" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(track.volume * 100)}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateTrack(track.id, (t) => ({
                      ...t,
                      volume: Number(e.target.value) / 100,
                    }))
                  }
                  aria-label={`${track.name} volume`}
                  className="studio-slider flex-1"
                />
                <span className="font-mono text-[11px] text-zinc-400 w-7 text-right tabular-nums">
                  {Math.round(track.volume * 100)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Track Voice / Kit Inspector */}
      {selectedTrack && (
        <div className="border-t border-[#252830] bg-[#111317] p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-200 truncate">
              {selectedTrack.name} Voice
            </span>
            <span className="text-[11px] font-mono text-zinc-400">
              {selectedTrack.type === 'drums' ? 'Drum Synth' : 'Poly Synth'}
            </span>
          </div>

          {selectedTrack.type === 'drums' ? (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Drum Kit Sound
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(DRUM_KITS) as DrumKitId[]).map((kitId) => (
                    <button
                      key={kitId}
                      type="button"
                      onClick={() =>
                        onUpdateTrack(selectedTrack.id, (t) => ({
                          ...t,
                          drumKit: kitId,
                        }))
                      }
                      className={`px-2 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                        selectedTrack.drumKit === kitId
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#171A20] border-[#262A33] text-zinc-300 hover:bg-[#1E222A]'
                      }`}
                    >
                      {DRUM_KITS[kitId].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Preset Selector */}
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-zinc-400 w-12 shrink-0">
                  Preset
                </label>
                <select
                  value={selectedTrack.synth.presetId}
                  onChange={(e) => {
                    const presetId = e.target.value as SynthPresetId;
                    onUpdateTrack(selectedTrack.id, (t) => ({
                      ...t,
                      synth: { ...SYNTH_PRESETS[presetId].params },
                    }));
                  }}
                  className="flex-1 bg-[#181B21] border border-[#2A2E38] rounded px-2 py-1 text-xs text-zinc-100 outline-none focus:border-amber-500"
                >
                  {(Object.keys(SYNTH_PRESETS) as SynthPresetId[]).map((pid) => (
                    <option key={pid} value={pid}>
                      {SYNTH_PRESETS[pid].label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Waveform Segmented Buttons */}
              <div className="grid grid-cols-4 gap-1 bg-[#171A20] p-1 rounded border border-[#252830]">
                {(
                  [
                    { id: 'sine', label: 'Sin' },
                    { id: 'triangle', label: 'Tri' },
                    { id: 'sawtooth', label: 'Saw' },
                    { id: 'square', label: 'Sqr' },
                  ] as { id: WaveformType; label: string }[]
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => updateSynth({ waveform: w.id })}
                    className={`py-1 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                      selectedTrack.synth.waveform === w.id
                        ? 'bg-amber-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              {/* Cutoff & Resonance */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Filter Cutoff</span>
                  <span className="font-mono text-zinc-200 tabular-nums">
                    {Math.round(selectedTrack.synth.cutoff)} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={10000}
                  step={20}
                  value={selectedTrack.synth.cutoff}
                  onChange={(e) =>
                    updateSynth({ cutoff: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Res</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {selectedTrack.synth.resonance.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={14}
                    step={0.5}
                    value={selectedTrack.synth.resonance}
                    onChange={(e) =>
                      updateSynth({ resonance: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Detune</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {selectedTrack.synth.detune}ct
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={35}
                    step={1}
                    value={selectedTrack.synth.detune}
                    onChange={(e) =>
                      updateSynth({ detune: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Attack</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {Math.round(selectedTrack.synth.attack * 1000)}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={800}
                    step={4}
                    value={Math.round(selectedTrack.synth.attack * 1000)}
                    onChange={(e) =>
                      updateSynth({ attack: Number(e.target.value) / 1000 })
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Release</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {Math.round(selectedTrack.synth.release * 1000)}ms
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={1800}
                    step={10}
                    value={Math.round(selectedTrack.synth.release * 1000)}
                    onChange={(e) =>
                      updateSynth({ release: Number(e.target.value) / 1000 })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Reverb</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {Math.round(selectedTrack.synth.reverbSend * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedTrack.synth.reverbSend * 100)}
                    onChange={(e) =>
                      updateSynth({ reverbSend: Number(e.target.value) / 100 })
                    }
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-0.5">
                    <span className="text-zinc-400">Delay</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {Math.round(selectedTrack.synth.delaySend * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedTrack.synth.delaySend * 100)}
                    onChange={(e) =>
                      updateSynth({ delaySend: Number(e.target.value) / 100 })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
