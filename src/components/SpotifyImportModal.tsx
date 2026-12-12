import React, { useEffect, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Layers,
  Loader2,
  Music,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { BarsCount, ProjectState } from '../types/music';
import { NOTE_NAMES_SHARP, SCALE_DEFINITIONS } from '../utils/musicTheory';
import {
  buildProjectFromSpotifyExtraction,
  SpotifyExtractionResponse,
} from '../utils/spotifyProjectBuilder';

interface SpotifyImportModalProps {
  open: boolean;
  onClose: () => void;
  onLoadProject: (project: ProjectState, startPlaying: boolean) => void;
}

const EXAMPLE_URL = 'https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b';

export const SpotifyImportModal: React.FC<SpotifyImportModalProps> = ({
  open,
  onClose,
  onLoadProject,
}) => {
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [segmentBars, setSegmentBars] = useState<BarsCount>(4);
  const [sectionMode, setSectionMode] = useState<'auto' | 'custom'>('auto');
  const [customSections, setCustomSections] = useState<number>(4);
  const [isExtracting, setIsExtracting] = useState(false);
  const [stageMessage, setStageMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<SpotifyExtractionResponse | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setIsExtracting(false);
    }
  }, [open]);

  useEffect(() => {
    if (!isExtracting) return;
    const messages = [
      'Resolving Spotify track metadata...',
      'Analyzing tempo, key, chords & groove with AI...',
      'Separating Drums, Bass, Chords & Lead tracks...',
    ];
    let idx = 0;
    setStageMessage(messages[0]);
    const interval = window.setInterval(() => {
      idx = Math.min(messages.length - 1, idx + 1);
      setStageMessage(messages[idx]);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [isExtracting]);

  if (!open) return null;

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = spotifyUrl.trim();
    if (!trimmed) {
      setErrorMsg('Paste a Spotify track URL first.');
      return;
    }

    setErrorMsg(null);
    setResult(null);
    setIsExtracting(true);

    try {
      const safeCustomCount = Math.max(1, Math.round(customSections) || 1);
      const response = await fetch('/api/spotify/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotifyUrl: trimmed,
          segmentBars,
          segmentsCount: sectionMode === 'auto' ? 'auto' : safeCustomCount,
        }),
      });

      const payload = (await response.json()) as SpotifyExtractionResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          payload?.error || `Extraction failed (HTTP ${response.status})`
        );
      }

      setResult(payload);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to extract 4 tracks from that Spotify link.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleApply = (startPlaying: boolean) => {
    if (!result) return;
    const builtProject = buildProjectFromSpotifyExtraction(result);
    onLoadProject(builtProject, startPlaying);
    onClose();
  };

  const totals = result
    ? result.segments.reduce(
        (acc, seg) => ({
          drums: acc.drums + (seg.drums?.length || 0),
          bass: acc.bass + (seg.bassNotes?.length || 0),
          chords: acc.chords + (seg.chordNotes?.length || 0),
          lead: acc.lead + (seg.leadNotes?.length || 0),
        }),
        { drums: 0, bass: 0, chords: 0, lead: 0 }
      )
    : null;

  const keyLabel = result
    ? `${NOTE_NAMES_SHARP[result.rootNote] || 'C'} ${SCALE_DEFINITIONS[result.scaleMode]?.label || result.scaleMode}`
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-lg border border-[#2B2F3A] bg-[#15181D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252830] shrink-0">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Import Spotify Track (AI 4-Track Split)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#222630] cursor-pointer"
            aria-label="Close Spotify import dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleExtract} className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="spotify-url-input"
                className="text-xs font-medium text-zinc-300"
              >
                Spotify Track Link
              </label>
              <button
                type="button"
                onClick={() => {
                  setSpotifyUrl(EXAMPLE_URL);
                  setErrorMsg(null);
                }}
                className="text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                Use sample track
              </button>
            </div>
            <input
              id="spotify-url-input"
              type="text"
              value={spotifyUrl}
              onChange={(e) => setSpotifyUrl(e.target.value)}
              placeholder="https://open.spotify.com/track/..."
              disabled={isExtracting}
              className="w-full rounded-md border border-[#2A2E39] bg-[#0E1013] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500/70 font-mono"
            />
            <p className="text-[11px] text-zinc-400">
              AI extracts playable Drums, Bass, Chords, and Lead MIDI tracks aligned to your loop grid.
            </p>
          </div>

          {/* Extraction Arrangement Settings */}
          <div className="space-y-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-zinc-400">
                Bars per Section
              </span>
              <div className="flex items-center gap-1 rounded-md border border-[#252830] bg-[#0E1013] p-1">
                {([1, 2, 3, 4] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    disabled={isExtracting}
                    onClick={() => setSegmentBars(b)}
                    className={`flex-1 py-1 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                      segmentBars === b
                        ? 'bg-[#252933] text-zinc-100'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {b} {b === 1 ? 'Bar' : 'Bars'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-400">
                  Sections (No Limit)
                </span>
                <span className="text-[11px] text-zinc-500">
                  {sectionMode === 'auto'
                    ? 'AI extracts full song structure'
                    : `${Math.max(1, Math.round(customSections) || 1)} ordered sections`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-md border border-[#252830] bg-[#0E1013] p-1 flex-1 min-w-[200px]">
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => setSectionMode('auto')}
                    className={`flex-1 py-1 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      sectionMode === 'auto'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    Auto (Full Song)
                  </button>
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => setSectionMode('custom')}
                    className={`flex-1 py-1 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      sectionMode === 'custom'
                        ? 'bg-[#252933] text-zinc-100 border border-[#353B48]'
                        : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                    }`}
                  >
                    Custom Count
                  </button>
                </div>

                {sectionMode === 'custom' && (
                  <div className="flex items-center gap-1 rounded-md border border-[#252830] bg-[#0E1013] p-1">
                    <button
                      type="button"
                      disabled={isExtracting || customSections <= 1}
                      onClick={() => setCustomSections((n) => Math.max(1, n - 1))}
                      className="w-6 h-6 flex items-center justify-center rounded text-zinc-300 hover:bg-[#1E222B] disabled:opacity-35 cursor-pointer text-xs"
                      aria-label="Decrease sections"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={customSections}
                      disabled={isExtracting}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setCustomSections(Number.isNaN(val) ? 1 : Math.max(1, val));
                      }}
                      aria-label="Number of sections"
                      className="w-14 bg-transparent text-center font-mono text-xs font-semibold text-zinc-100 outline-none tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={isExtracting}
                      onClick={() => setCustomSections((n) => Math.max(1, n + 1))}
                      className="w-6 h-6 flex items-center justify-center rounded text-zinc-300 hover:bg-[#1E222B] cursor-pointer text-xs"
                      aria-label="Increase sections"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              {sectionMode === 'custom' && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-zinc-500">Quick:</span>
                  {[1, 2, 4, 8, 12, 16].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={isExtracting}
                      onClick={() => setCustomSections(preset)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                        customSections === preset
                          ? 'bg-[#252933] text-amber-300 border border-amber-500/35'
                          : 'bg-[#111318] text-zinc-400 hover:text-zinc-200 border border-[#232732]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Submit Extract */}
          <button
            type="submit"
            disabled={isExtracting || !spotifyUrl.trim()}
            className="w-full flex items-center justify-center gap-2 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{stageMessage || 'Extracting tracks...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{result ? 'Re-Extract 4 Tracks' : 'Extract 4 Tracks with AI'}</span>
              </>
            )}
          </button>

          {/* Error Notice */}
          {errorMsg && (
            <div className="rounded-md border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Extracted Preview */}
          {result && totals && (
            <div className="rounded-lg border border-[#262A34] bg-[#0E1013] p-3.5 space-y-3">
              <div className="flex items-start gap-3">
                {result.coverUrl ? (
                  <img
                    src={result.coverUrl}
                    alt={`${result.songTitle} cover`}
                    className="w-12 h-12 rounded object-cover border border-[#2B2F3A] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded bg-[#181C22] border border-[#2B2F3A] flex items-center justify-center shrink-0">
                    <Music className="w-5 h-5 text-emerald-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-zinc-100 truncate">
                    {result.songTitle}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">
                    {result.artist}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-amber-300 tabular-nums">
                    <span>{result.bpm} BPM</span>
                    <span className="text-zinc-600">·</span>
                    <span>{keyLabel}</span>
                    <span className="text-zinc-600">·</span>
                    <span>
                      {result.segments.length}{' '}
                      {result.segments.length === 1 ? 'Segment' : 'Segments'}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-zinc-300 leading-relaxed">
                {result.analysisSummary}
              </p>

              {/* 4 Extracted Tracks Breakdown */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    Drums
                  </div>
                  <div className="text-xs font-mono text-zinc-100 tabular-nums mt-0.5">
                    {totals.drums} hits
                  </div>
                </div>
                <div className="rounded border border-violet-500/30 bg-violet-500/10 px-2.5 py-2">
                  <div className="text-[11px] font-semibold text-violet-300">
                    Bass
                  </div>
                  <div className="text-xs font-mono text-zinc-100 tabular-nums mt-0.5">
                    {totals.bass} notes
                  </div>
                </div>
                <div className="rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-2">
                  <div className="text-[11px] font-semibold text-sky-300">
                    Chords
                  </div>
                  <div className="text-xs font-mono text-zinc-100 tabular-nums mt-0.5">
                    {totals.chords} notes
                  </div>
                </div>
                <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-2">
                  <div className="text-[11px] font-semibold text-amber-300">
                    Lead
                  </div>
                  <div className="text-xs font-mono text-zinc-100 tabular-nums mt-0.5">
                    {totals.lead} notes
                  </div>
                </div>
              </div>

              {/* Extracted Sections Strip */}
              <div className="space-y-1.5 pt-1 border-t border-[#1D2028]">
                <div className="text-[11px] font-medium text-zinc-400">
                  Extracted Sections ({result.segments.length})
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                  {result.segments.map((seg, i) => (
                    <span
                      key={`${seg.name}-${i}`}
                      className="inline-flex items-center gap-1 rounded border border-[#272C37] bg-[#14171D] px-2 py-0.5 text-[11px] text-zinc-200 tabular-nums"
                    >
                      <span className="font-mono text-zinc-500">{i + 1}.</span>
                      <span>{seg.name}</span>
                      <span className="font-mono text-zinc-500">{seg.bars}b</span>
                    </span>
                  ))}
                </div>
              </div>

              {result.sources && result.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 border-t border-[#1D2028] text-[11px] text-zinc-400">
                  <span>Sources:</span>
                  {result.sources.slice(0, 3).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-300 hover:text-emerald-300 underline decoration-zinc-600 truncate max-w-[160px]"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[#252830] bg-[#111317]">
          <div className="flex items-center gap-2">
            {result && (
              <>
                <button
                  type="button"
                  onClick={() => handleApply(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Load &amp; Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2B2F3A] bg-[#1C2028] hover:bg-[#252A34] text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-zinc-300" />
                  <span>Load into Studio</span>
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded border border-[#2B2F3A] bg-[#1A1D24] hover:bg-[#232730] text-xs text-zinc-300 cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
