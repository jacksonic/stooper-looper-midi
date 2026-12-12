import React, { useRef, useState } from 'react';
import {
  Cable,
  ChevronDown,
  Circle,
  Disc3,
  Download,
  FileAudio,
  FileCode2,
  FileMusic,
  FolderOpen,
  Link2,
  Play,
  QrCode,
  Square,
  Timer,
  Upload,
} from 'lucide-react';
import { BarsCount, ProjectState } from '../types/music';
import { NOTE_NAMES_SHARP, SCALE_DEFINITIONS } from '../utils/musicTheory';

interface TopTransportBarProps {
  project: ProjectState;
  isPlaying: boolean;
  isRecording: boolean;
  metronomeEnabled: boolean;
  currentStep: number;
  midiConnectedCount: number;
  midiActivityFlash: boolean;
  isExportingWav: boolean;
  onTogglePlay: () => void;
  onToggleRecord: () => void;
  onToggleMetronome: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeSwing: (swing: number) => void;
  onChangeBars: (bars: BarsCount) => void;
  onChangeProjectName: (name: string) => void;
  onOpenMidiModal: () => void;
  onOpenSpotifyImport: () => void;
  onLoadPreset: (presetKey: string) => void;
  onImportJson: (file: File) => void;
  onExportJson: () => void;
  onCopyShareLink: () => void;
  onOpenShareQrModal: () => void;
  onExportMidi: () => void;
  onExportWav: () => void;
}

export const TopTransportBar: React.FC<TopTransportBarProps> = ({
  project,
  isPlaying,
  isRecording,
  metronomeEnabled,
  currentStep,
  midiConnectedCount,
  midiActivityFlash,
  isExportingWav,
  onTogglePlay,
  onToggleRecord,
  onToggleMetronome,
  onChangeBpm,
  onChangeSwing,
  onChangeBars,
  onChangeProjectName,
  onOpenMidiModal,
  onOpenSpotifyImport,
  onLoadPreset,
  onImportJson,
  onExportJson,
  onCopyShareLink,
  onOpenShareQrModal,
  onExportMidi,
  onExportWav,
}) => {
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const barNum = Math.floor(currentStep / 16) + 1;
  const beatNum = Math.floor((currentStep % 16) / 4) + 1;
  const stepNum = (currentStep % 4) + 1;
  const keyLabel = `${NOTE_NAMES_SHARP[project.rootNote]} ${SCALE_DEFINITIONS[project.scaleMode].label.split(' ')[0]}`;

  return (
    <header className="relative z-30 flex items-center justify-between gap-4 border-b border-[#252830] bg-[#14161A] px-4 py-2.5">
      {/* Zone 1: Brand & Editable Session Title */}
      <div className="flex items-center gap-4 min-w-0">
        <span className="font-display text-base font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0">
          StooperLooper
        </span>
        <span className="h-4 w-px bg-[#2A2D36] shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={project.name}
          onChange={(e) => onChangeProjectName(e.target.value)}
          aria-label="Project name"
          className="w-36 sm:w-44 bg-transparent text-sm font-medium text-zinc-200 border border-transparent hover:border-[#2E323C] focus:border-amber-500/70 focus:bg-[#1B1E24] rounded px-2 py-1 outline-none transition-colors truncate"
        />
        <span className="hidden xl:inline text-xs text-zinc-400 whitespace-nowrap shrink-0">
          {keyLabel} · 4/4
        </span>
      </div>

      {/* Zone 2: Transport & Master Clock */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Play / Stop & Record */}
        <div className="flex items-center gap-1.5 bg-[#0E1013] border border-[#252830] rounded-lg p-1">
          <button
            type="button"
            onClick={onTogglePlay}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isPlaying
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
            }`}
            title={isPlaying ? 'Stop Loop (Space)' : 'Play Loop (Space)'}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? 'Stop' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleRecord}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1C1F26]'
            }`}
            title="Arm Loop Overdub Recording"
          >
            <Circle className={`w-3 h-3 ${isRecording ? 'fill-red-500 text-red-500' : ''}`} />
            <span>Rec</span>
          </button>

          <button
            type="button"
            onClick={onToggleMetronome}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              metronomeEnabled
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1C1F26]'
            }`}
            title="Toggle Metronome Click"
          >
            <Timer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Click</span>
          </button>
        </div>

        {/* Transport Position Readout */}
        <div className="hidden md:flex items-center gap-2 bg-[#0E1013] border border-[#252830] rounded-lg px-3 py-1.5">
          <span className="font-mono text-sm font-semibold text-amber-400 tracking-wider tabular-nums whitespace-nowrap">
            {barNum}.{beatNum}.{stepNum}
          </span>
        </div>

        {/* BPM Control */}
        <div className="flex items-center gap-1.5 bg-[#0E1013] border border-[#252830] rounded-lg px-2.5 py-1">
          <span className="text-xs text-zinc-400 whitespace-nowrap">BPM</span>
          <button
            type="button"
            onClick={() => onChangeBpm(Math.max(40, project.bpm - 1))}
            className="w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#1E2128] text-xs cursor-pointer"
            aria-label="Decrease BPM"
          >
            -
          </button>
          <input
            type="number"
            min={40}
            max={240}
            value={project.bpm}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isNaN(v)) onChangeBpm(Math.max(40, Math.min(240, v)));
            }}
            aria-label="Tempo BPM"
            className="w-11 bg-transparent text-center font-mono text-xs font-semibold text-zinc-100 outline-none tabular-nums"
          />
          <button
            type="button"
            onClick={() => onChangeBpm(Math.min(240, project.bpm + 1))}
            className="w-5 h-5 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#1E2128] text-xs cursor-pointer"
            aria-label="Increase BPM"
          >
            +
          </button>
        </div>

        {/* Segment Bars (up to 4 bars) */}
        <div
          className="hidden lg:flex items-center gap-1 bg-[#0E1013] border border-[#252830] rounded-lg p-1"
          title="Bars in active segment (1 to 4)"
        >
          <span className="text-xs text-zinc-400 px-1.5 whitespace-nowrap">Bars</span>
          {([1, 2, 3, 4] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onChangeBars(b)}
              className={`px-2 py-1 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                project.bars === b
                  ? 'bg-[#252932] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {b}
            </button>
          ))}
        </div>

        {/* Swing */}
        <div className="hidden xl:flex items-center gap-2 bg-[#0E1013] border border-[#252830] rounded-lg px-2.5 py-1.5">
          <span className="text-xs text-zinc-400 whitespace-nowrap">Swing</span>
          <input
            type="range"
            min={0}
            max={40}
            value={Math.round(project.swing * 100)}
            onChange={(e) => onChangeSwing(Number(e.target.value) / 100)}
            aria-label="Swing percentage"
            className="studio-slider w-14"
          />
          <span className="font-mono text-xs text-zinc-300 w-8 text-right tabular-nums">
            {Math.round(project.swing * 100)}%
          </span>
        </div>
      </div>

      {/* Zone 3: Hardware MIDI & Project I/O */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenMidiModal}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            midiActivityFlash
              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
              : midiConnectedCount > 0
                ? 'bg-[#19221F] border-emerald-700/50 text-emerald-300 hover:border-emerald-500/70'
                : 'bg-[#1A1D23] border-[#2B2F3A] text-zinc-300 hover:text-white hover:border-[#3A3F4D]'
          }`}
          title="Configure Hardware MIDI Devices"
        >
          <Cable className="w-3.5 h-3.5" />
          <span>MIDI</span>
          {midiConnectedCount > 0 && (
            <span className="font-mono text-[11px] text-emerald-400">
              {midiConnectedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setShowPresetsMenu(false);
            setShowExportMenu(false);
            onOpenSpotifyImport();
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Import Spotify Track & Extract 4 AI Stems"
        >
          <Disc3 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Spotify AI</span>
        </button>

        {/* Presets Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowPresetsMenu((s) => !s);
              setShowExportMenu(false);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2B2F3A] bg-[#1A1D23] text-xs font-medium text-zinc-200 hover:bg-[#22262E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Sessions</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {showPresetsMenu && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-lg border border-[#2B2F3A] bg-[#181B20] shadow-xl py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  onLoadPreset('midnight');
                  setShowPresetsMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <div className="font-medium">Midnight Pulse</div>
                <div className="text-zinc-400">118 BPM · A Minor · 4 Tracks</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadPreset('horizon');
                  setShowPresetsMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <div className="font-medium">Neon Horizon</div>
                <div className="text-zinc-400">102 BPM · C Major · 3 Tracks</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoadPreset('blank');
                  setShowPresetsMenu(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <div className="font-medium">Blank Canvas</div>
                <div className="text-zinc-400">120 BPM · Empty Session</div>
              </button>
              <div className="my-1 border-t border-[#262A33]" />
              <button
                type="button"
                onClick={() => {
                  setShowPresetsMenu(false);
                  onOpenSpotifyImport();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-emerald-300 hover:bg-[#232730] cursor-pointer"
              >
                <Disc3 className="w-3.5 h-3.5" />
                <span>Import Spotify Link (AI)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPresetsMenu(false);
                  fileInputRef.current?.click();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-amber-300 hover:bg-[#232730] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Project JSON</span>
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onImportJson(file);
              e.target.value = '';
            }
          }}
        />

        {/* Export Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((s) => !s);
              setShowPresetsMenu(false);
            }}
            disabled={isExportingWav}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 hover:bg-amber-400 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingWav ? 'Rendering WAV...' : 'Export'}</span>
            <ChevronDown className="w-3 h-3" />
          </button>

          {showExportMenu && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-lg border border-[#2B2F3A] bg-[#181B20] shadow-xl py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5 text-amber-400" />
                <div className="text-left">
                  <div className="font-medium">Download Project (.json)</div>
                  <div className="text-[11px] text-zinc-400">Full multi-track session</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCopyShareLink();
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-violet-400" />
                <div className="text-left">
                  <div className="font-medium">Copy Share Link</div>
                  <div className="text-[11px] text-zinc-400">ZIP-compressed ?project= URL</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenShareQrModal();
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-300" />
                <div className="text-left">
                  <div className="font-medium">Share QR Code</div>
                  <div className="text-[11px] text-zinc-400">ZIP-compressed PNG &amp; link</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportMidi();
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <FileMusic className="w-3.5 h-3.5 text-sky-400" />
                <div className="text-left">
                  <div className="font-medium">Export MIDI (.mid)</div>
                  <div className="text-[11px] text-zinc-400">Multi-track SMF Type 1</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportWav();
                  setShowExportMenu(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 hover:bg-[#232730] cursor-pointer"
              >
                <FileAudio className="w-3.5 h-3.5 text-emerald-400" />
                <div className="text-left">
                  <div className="font-medium">Export Audio (.wav)</div>
                  <div className="text-[11px] text-zinc-400">44.1kHz stereo mixdown</div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
