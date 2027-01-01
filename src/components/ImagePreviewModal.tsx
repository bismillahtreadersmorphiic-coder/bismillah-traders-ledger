import { useState } from 'react';
import { CheckCircle2, Download, ExternalLink, MessageCircle, X } from 'lucide-react';
import { downloadDataUrl, shareImageFirstWhatsApp } from '../lib/receiptEngine';

interface ImagePreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  imageDataUrl: string;
  filename: string;
  whatsappPhone?: string;
  whatsappCaption?: string;
}

export function ImagePreviewModal({
  open,
  onClose,
  title,
  imageDataUrl,
  filename,
  whatsappPhone,
}: ImagePreviewModalProps) {
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'warn';
    message: string;
    whatsappUrl?: string;
    whatsappAppUrl?: string;
  } | null>(null);

  if (!open || !imageDataUrl) return null;

  const handleClose = () => {
    setToast(null);
    onClose();
  };

  const handleShareWhatsApp = async () => {
    if (!whatsappPhone || busy) return;
    setBusy(true);
    setToast(null);
    try {
      const result = await shareImageFirstWhatsApp({
        dataUrl: imageDataUrl,
        filename,
        phone: whatsappPhone,
      });
      if (result.mode !== 'cancelled' && result.message) {
        setToast({
          type: result.mode === 'fallback' ? 'warn' : 'success',
          message: result.message,
          whatsappUrl: result.whatsappUrl,
          whatsappAppUrl: result.whatsappAppUrl,
        });
      }
    } catch {
      setToast({
        type: 'warn',
        message: 'Could not prepare the receipt PNG. Please click "Download .img" to save it.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="glass-surface w-full max-w-2xl rounded-2xl border border-[#D4AF37]/45 p-5 shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
          <h3 className="font-display text-base sm:text-lg font-bold text-[#F3D27A] truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 flex justify-center">
          <img
            src={imageDataUrl}
            alt={title}
            className="max-w-full rounded-xl border border-[#D4AF37]/30 bg-white shadow-lg"
          />
        </div>

        {toast && (
          <div
            className={`mb-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              toast.type === 'success'
                ? 'bg-emerald-950/85 border-emerald-400/50 text-emerald-100'
                : 'bg-amber-950/85 border-[#D4AF37]/50 text-[#F3D27A]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toast.message}</span>
            </span>
            {(toast.whatsappUrl || toast.whatsappAppUrl) && (
              <div className="flex items-center gap-3 whitespace-nowrap">
                {toast.whatsappUrl && (
                  <a
                    href={toast.whatsappUrl}
                    target="whatsapp_chat_target"
                    rel="noreferrer"
                    className="underline inline-flex items-center gap-1 text-white"
                  >
                    <span>Open WhatsApp</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {toast.whatsappAppUrl && (
                  <a
                    href={toast.whatsappAppUrl}
                    className="underline text-[#F3D27A] hover:text-white"
                  >
                    App
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => downloadDataUrl(imageDataUrl, filename)}
            className="min-h-[44px] px-5 rounded-xl bg-[#D4AF37] text-[#0A1F44] font-semibold text-sm inline-flex items-center gap-2 hover:bg-[#F3D27A] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download .img</span>
          </button>
          {whatsappPhone && (
            <button
              type="button"
              onClick={handleShareWhatsApp}
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white font-semibold text-sm inline-flex items-center gap-2 hover:bg-emerald-500 cursor-pointer disabled:opacity-60"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{busy ? 'Preparing .img...' : 'Share on WhatsApp'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
