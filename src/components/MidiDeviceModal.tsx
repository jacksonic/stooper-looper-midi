import React from 'react';
import { Cable, RefreshCw, X } from 'lucide-react';
import { WebMidiStatus } from '../midi/webMidi';
import { MidiActivityLog } from '../types/music';

interface MidiDeviceModalProps {
  open: boolean;
  status: WebMidiStatus;
  selectedInputId: string | 'all';
  selectedOutputId: string | null;
  sendSequenceToMidiOut: boolean;
  channelFilter: number | 'all';
  recentLogs: MidiActivityLog[];
  onClose: () => void;
  onRefreshMidi: () => void;
  onSelectInput: (id: string | 'all') => void;
  onSelectOutput: (id: string | null) => void;
  onToggleSendOut: (enabled: boolean) => void;
  onChangeChannelFilter: (ch: number | 'all') => void;
}

export const MidiDeviceModal: React.FC<MidiDeviceModalProps> = ({
  open,
  status,
  selectedInputId,
  selectedOutputId,
  sendSequenceToMidiOut,
  channelFilter,
  recentLogs,
  onClose,
  onRefreshMidi,
  onSelectInput,
  onSelectOutput,
  onToggleSendOut,
  onChangeChannelFilter,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg border border-[#2B2F3A] bg-[#15181D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252830]">
          <div className="flex items-center gap-2">
            <Cable className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Hardware MIDI Configuration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#222630] cursor-pointer"
            aria-label="Close MIDI settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Connection Status & Refresh */}
          <div className="flex items-center justify-between gap-3 bg-[#0E1013] border border-[#23262F] rounded-md px-3 py-2.5">
            <div className="text-xs">
              <div className="font-medium text-zinc-200">
                {!status.supported
                  ? 'Web MIDI Unavailable'
                  : status.connected
                    ? `${status.inputs.length} Input(s) · ${status.outputs.length} Output(s) detected`
                    : 'Not Connected'}
              </div>
              {status.error && (
                <div className="text-red-300 mt-0.5">{status.error}</div>
              )}
            </div>
            <button
              type="button"
              onClick={onRefreshMidi}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1E222A] hover:bg-[#282D37] text-xs font-medium text-zinc-100 transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Scan Devices</span>
            </button>
          </div>

          {/* Input / Output Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                MIDI Input Device
              </label>
              <select
                value={selectedInputId}
                onChange={(e) => onSelectInput(e.target.value)}
                className="w-full bg-[#0E1013] border border-[#282C36] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-500"
              >
                <option value="all">All Connected Inputs</option>
                {status.inputs.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name} ({dev.manufacturer})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                MIDI Channel Filter
              </label>
              <select
                value={channelFilter}
                onChange={(e) =>
                  onChangeChannelFilter(
                    e.target.value === 'all' ? 'all' : Number(e.target.value)
                  )
                }
                className="w-full bg-[#0E1013] border border-[#282C36] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-500"
              >
                <option value="all">Omni (All Channels 1–16)</option>
                {Array.from({ length: 16 }).map((_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    Channel {idx + 1}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                MIDI Output Hardware (Optional)
              </label>
              <select
                value={selectedOutputId || ''}
                onChange={(e) =>
                  onSelectOutput(e.target.value ? e.target.value : null)
                }
                className="w-full bg-[#0E1013] border border-[#282C36] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-500"
              >
                <option value="">Internal Web Audio Synth Only</option>
                {status.outputs.map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name} ({dev.manufacturer})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={sendSequenceToMidiOut}
                onChange={(e) => onToggleSendOut(e.target.checked)}
                disabled={!selectedOutputId}
                className="accent-amber-500"
              />
              <span>Transmit loop sequencer notes to selected MIDI Output</span>
            </label>
          </div>

          {/* Real Incoming MIDI Monitor */}
          <div>
            <div className="text-xs text-zinc-400 mb-1">
              Incoming MIDI Activity
            </div>
            <div className="h-28 overflow-y-auto bg-[#0B0D10] border border-[#22252E] rounded p-2 font-mono text-[11px] space-y-0.5">
              {recentLogs.length === 0 ? (
                <div className="text-zinc-500 py-6 text-center">
                  No MIDI messages received yet. Connect a USB/MIDI controller and play a note.
                </div>
              ) : (
                recentLogs.map((log) => (
                  <div key={log.id} className="text-zinc-300 flex justify-between">
                    <span>{log.summary}</span>
                    <span className="text-zinc-500">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
