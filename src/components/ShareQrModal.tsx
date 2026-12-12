import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileArchive, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import { ProjectState } from '../types/music';
import {
  buildProjectShareQrData,
  ShareUrlWithCompressionStats,
} from '../utils/projectShare';

interface ShareQrModalProps {
  open: boolean;
  project: ProjectState;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function formatByteCount(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const ShareQrModal: React.FC<ShareQrModalProps> = ({
  open,
  project,
  onClose,
  onNotify,
}) => {
  const [shareData, setShareData] =
    useState<ShareUrlWithCompressionStats | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setErrorMsg(null);
    setQrDataUrl(null);
    setCopied(false);

    (async () => {
      try {
        const data = buildProjectShareQrData(project);
        if (cancelled) return;
        setShareData(data);

        const prefix = 'https://jacksonic.github.io/stooper-looper-midi/?project=';
        const qrInput: QRCode.QRCodeSegment[] | string =
          data.encoding === 'base32-zip' && data.url.startsWith(prefix)
            ? [
                { data: new TextEncoder().encode(prefix), mode: 'byte' },
                { data: data.url.slice(prefix.length), mode: 'alphanumeric' },
              ]
            : data.url;

        try {
          const dataUrl = await QRCode.toDataURL(qrInput, {
            width: 320,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#0E1013',
              light: '#F4F4F5',
            },
          });
          if (!cancelled) setQrDataUrl(dataUrl);
        } catch {
          // Retry with Low error correction for maximum QR capacity
          try {
            const dataUrl = await QRCode.toDataURL(qrInput, {
              width: 320,
              margin: 2,
              errorCorrectionLevel: 'L',
              color: {
                dark: '#0E1013',
                light: '#F4F4F5',
              },
            });
            if (!cancelled) setQrDataUrl(dataUrl);
          } catch {
            if (!cancelled) {
              setErrorMsg(
                `Even with ZIP compression (${formatByteCount(data.rawJsonBytes)} → ${formatByteCount(data.zipBytes)}), this session exceeds maximum QR code capacity. Copy the share link or download Project (.json) instead.`
              );
            }
          }
        }
      } catch {
        if (!cancelled) {
          setErrorMsg('Could not generate share QR code.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, project]);

  if (!open) return null;

  const shareUrl = shareData?.url || '';

  const handleCopyUrl = async () => {
    if (!shareUrl) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      onNotify('Copied ZIP-compressed share link to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not copy share link to clipboard');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const safeName =
      (project.name || 'stooperlooper-session')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'stooperlooper-session';
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `${safeName}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify('Downloaded QR code PNG');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[#2B2F3A] bg-[#15181D] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#252830]">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm font-semibold text-zinc-100">
              Share Session QR Code
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-[#222630] cursor-pointer"
            aria-label="Close Share QR dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col items-center space-y-4">
          <div className="text-center">
            <div className="text-sm font-medium text-zinc-100">
              {project.name}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {project.bpm} BPM · {project.bars}{' '}
              {project.bars === 1 ? 'Bar' : 'Bars'} · {project.tracks.length}{' '}
              Tracks
            </div>
          </div>

          {qrDataUrl ? (
            <div className="p-3 rounded-lg bg-[#F4F4F5] border border-[#2B2F3A] shadow-inner">
              <img
                src={qrDataUrl}
                alt={`QR code to open ${project.name} on stooper-looper.ai.studio`}
                className="w-60 h-60 block rendering-pixelated"
              />
            </div>
          ) : errorMsg ? (
            <div className="w-full rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-4 text-xs text-amber-200 text-center">
              {errorMsg}
            </div>
          ) : (
            <div className="w-60 h-60 rounded-lg border border-[#252830] bg-[#0E1013] flex items-center justify-center text-xs text-zinc-400">
              Generating QR code...
            </div>
          )}

          {/* ZIP Compression Summary */}
          {shareData && (
            <div className="w-full flex items-center justify-between gap-2 rounded border border-[#232732] bg-[#0E1013] px-3 py-2 text-[11px] font-mono tabular-nums">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <FileArchive className="w-3.5 h-3.5 shrink-0" />
                <span>ZIP Compressed</span>
              </span>
              <span className="text-zinc-300">
                {formatByteCount(shareData.rawJsonBytes)} →{' '}
                <span className="text-emerald-300 font-semibold">
                  {formatByteCount(shareData.zipBytes)}
                </span>{' '}
                <span className="text-zinc-500">
                  ({shareData.savingsPercent}% smaller)
                </span>
              </span>
            </div>
          )}

          {/* Share URL Field */}
          <div className="w-full space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Share URL</span>
              {shareUrl && (
                <span className="font-mono tabular-nums text-zinc-500">
                  {shareUrl.length} chars
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Share URL"
                className="flex-1 min-w-0 rounded border border-[#262A34] bg-[#0E1013] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 outline-none focus:border-amber-500/60"
              />
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                disabled={!shareUrl}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#2B2F3A] bg-[#1C2028] hover:bg-[#252A34] text-xs font-medium text-zinc-100 cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-zinc-300" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[#252830] bg-[#111317]">
          <button
            type="button"
            onClick={handleDownloadQr}
            disabled={!qrDataUrl}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download QR (.png)</span>
          </button>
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
