import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ClipboardPaste,
  Copy,
  Plus,
  Repeat,
  X,
} from 'lucide-react';
import { BarsCount, ProjectSegment, SegmentClipboard } from '../types/music';

interface SegmentArrangementBarProps {
  segments: ProjectSegment[];
  activeSegmentId: string;
  playingSegmentId: string | null;
  isPlaying: boolean;
  playbackScope: 'segment' | 'song';
  segmentClipboard: SegmentClipboard | null;
  onSelectSegment: (segmentId: string) => void;
  onAddSegment: () => void;
  onCopySegment: () => void;
  onPasteSegmentCopy: () => void;
  onReorderSegment: (fromIndex: number, toIndex: number) => void;
  onRenameSegment: (segmentId: string, name: string) => void;
  onChangeActiveBars: (bars: BarsCount) => void;
  onDeleteSegment: (segmentId: string) => void;
  onChangePlaybackScope: (scope: 'segment' | 'song') => void;
}

export const SegmentArrangementBar: React.FC<SegmentArrangementBarProps> = ({
  segments,
  activeSegmentId,
  playingSegmentId,
  isPlaying,
  playbackScope,
  segmentClipboard,
  onSelectSegment,
  onAddSegment,
  onCopySegment,
  onPasteSegmentCopy,
  onReorderSegment,
  onRenameSegment,
  onChangeActiveBars,
  onDeleteSegment,
  onChangePlaybackScope,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const activeIdx = Math.max(
    0,
    segments.findIndex((s) => s.id === activeSegmentId)
  );
  const activeSegment = segments[activeIdx] || segments[0];
  const totalBars = segments.reduce((sum, seg) => sum + seg.bars, 0);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-[#121419] border-b border-[#23262F]">
      {/* Left: Label + Loop Mode Toggle */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-xs font-semibold text-zinc-200 whitespace-nowrap">
            Segments
          </span>
          <span className="font-mono text-[11px] text-zinc-400 tabular-nums whitespace-nowrap">
            {segments.length} · {totalBars} {totalBars === 1 ? 'Bar' : 'Bars'}
          </span>
        </div>

        <div className="flex items-center gap-0.5 bg-[#0C0E11] border border-[#242832] rounded p-0.5">
          <button
            type="button"
            onClick={() => onChangePlaybackScope('segment')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              playbackScope === 'segment'
                ? 'bg-[#252A34] text-amber-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
            title="Loop only the selected segment"
          >
            <Repeat className="w-3 h-3" />
            <span>Loop Seg</span>
          </button>
          <button
            type="button"
            onClick={() => onChangePlaybackScope('song')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              playbackScope === 'song'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
            title="Play through all segments in sequence"
          >
            Play Song
          </button>
        </div>
      </div>

      {/* Center: Draggable / Scrollable Segment Strip */}
      <div className="flex-1 flex items-center gap-1.5 min-w-[200px] overflow-x-auto py-0.5">
        {segments.map((seg, idx) => {
          const isSelected = seg.id === activeSegmentId;
          const isCurrentlyPlaying =
            isPlaying &&
            (playbackScope === 'song'
              ? playingSegmentId === seg.id
              : isSelected);
          const isDropTarget = dropIndex === idx && dragIndex !== idx;

          return (
            <div
              key={seg.id}
              draggable={editingId !== seg.id}
              onDragStart={(e) => {
                setDragIndex(idx);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(idx));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropIndex !== idx) setDropIndex(idx);
              }}
              onDragLeave={() => {
                if (dropIndex === idx) setDropIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragIndex;
                setDragIndex(null);
                setDropIndex(null);
                if (from !== null && from !== idx) {
                  onReorderSegment(from, idx);
                }
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
              onClick={() => onSelectSegment(seg.id)}
              onDoubleClick={() => setEditingId(seg.id)}
              title="Click to select · Double-click to rename · Drag to reorder"
              className={`group flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs transition-colors shrink-0 cursor-pointer select-none ${
                isDropTarget
                  ? 'border-sky-400 bg-sky-500/15'
                  : isSelected
                    ? 'bg-[#21252E] border-amber-500/60 text-zinc-100'
                    : isCurrentlyPlaying
                      ? 'bg-[#192320] border-emerald-500/50 text-emerald-200'
                      : 'bg-[#161920] border-[#252933] text-zinc-300 hover:bg-[#1C2029] hover:border-[#323746]'
              } ${dragIndex === idx ? 'opacity-50' : ''}`}
            >
              <span
                className={`font-mono text-[10px] font-bold tabular-nums ${
                  isCurrentlyPlaying
                    ? 'text-emerald-400'
                    : isSelected
                      ? 'text-amber-400'
                      : 'text-zinc-500'
                }`}
              >
                {idx + 1}
              </span>

              {editingId === seg.id ? (
                <input
                  type="text"
                  autoFocus
                  value={seg.name}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onRenameSegment(seg.id, e.target.value)}
                  onBlur={() => setEditingId(null)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      setEditingId(null);
                    }
                  }}
                  aria-label="Segment name"
                  className="w-24 bg-[#0C0E11] border border-amber-500/50 rounded px-1 py-0 text-[11px] font-medium text-zinc-100 outline-none"
                />
              ) : (
                <span className="text-[11px] font-medium max-w-[110px] truncate">
                  {seg.name}
                </span>
              )}

              <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                {seg.bars}B
              </span>

              {segments.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSegment(seg.id);
                  }}
                  className="p-0.5 rounded text-zinc-500 hover:text-red-300 hover:bg-red-950/50 transition-colors cursor-pointer"
                  aria-label={`Delete ${seg.name}`}
                  title={`Remove ${seg.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Right: Segment Length (1-4 Bars), Reorder, Add, Copy, Paste Copy */}
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {/* Active Segment Bars (compact inline for narrow screens where TopTransportBar hides it) */}
        <div
          className="flex lg:hidden items-center gap-0.5 bg-[#0C0E11] border border-[#242832] rounded p-0.5"
          title="Bars in selected segment (up to 4)"
        >
          {([1, 2, 3, 4] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onChangeActiveBars(b)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                activeSegment?.bars === b
                  ? 'bg-[#252A34] text-zinc-100 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {b}B
            </button>
          ))}
        </div>

        {/* Reorder Active Segment */}
        <div className="flex items-center gap-0.5 bg-[#0C0E11] border border-[#242832] rounded p-0.5">
          <button
            type="button"
            disabled={activeIdx <= 0}
            onClick={() => onReorderSegment(activeIdx, activeIdx - 1)}
            className="p-1 rounded text-zinc-300 hover:bg-[#1E222B] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            title="Move selected segment left"
            aria-label="Move segment left"
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={activeIdx >= segments.length - 1}
            onClick={() => onReorderSegment(activeIdx, activeIdx + 1)}
            className="p-1 rounded text-zinc-300 hover:bg-[#1E222B] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            title="Move selected segment right"
            aria-label="Move segment right"
          >
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={onAddSegment}
          className="flex items-center gap-1 px-2.5 py-1 rounded border border-[#2B303C] bg-[#181B22] hover:bg-[#222631] text-[11px] font-medium text-zinc-100 transition-colors cursor-pointer whitespace-nowrap"
          title="Add a new segment (up to 4 bars)"
        >
          <Plus className="w-3 h-3 text-amber-400" />
          <span>Add</span>
        </button>

        <button
          type="button"
          onClick={onCopySegment}
          className="flex items-center gap-1 px-2 py-1 rounded border border-[#2B303C] bg-[#181B22] hover:bg-[#222631] text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          title={`Copy "${activeSegment?.name || 'Segment'}"`}
        >
          <Copy className="w-3 h-3 text-sky-400" />
          <span>Copy Seg</span>
        </button>

        <button
          type="button"
          disabled={!segmentClipboard}
          onClick={onPasteSegmentCopy}
          className="flex items-center gap-1 px-2 py-1 rounded border border-[#2B303C] bg-[#181B22] hover:bg-[#222631] text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed"
          title={
            segmentClipboard
              ? `Paste a copy of "${segmentClipboard.sourceSegmentName}" after current segment`
              : 'Copy a segment first'
          }
        >
          <ClipboardPaste className="w-3 h-3 text-emerald-400" />
          <span>Paste Copy</span>
        </button>
      </div>
    </div>
  );
};
