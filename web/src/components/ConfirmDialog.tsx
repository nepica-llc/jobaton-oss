import { useEffect, useRef, useState, useCallback } from "react";

interface Props {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
}

export default function ConfirmDialog({ open, title, description, confirmLabel = "Delete", onConfirm, onCancel }: Props) {
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const handleConfirm = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try { await onConfirm(); } finally { setBusy(false); }
  }, [busy, onConfirm]);

  useEffect(() => {
    if (open) cancelRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onCancel}>
      <div className="bg-[#1a1a2e] border border-white/10 rounded-xl p-6 max-w-sm w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()} role="alertdialog" aria-labelledby="cd-title" aria-describedby="cd-desc">
        <h3 id="cd-title" className="text-white font-semibold text-lg">{title}</h3>
        <p id="cd-desc" className="text-[#888] text-sm mt-2">{description}</p>
        <div className="flex justify-end gap-3 mt-6">
          <button ref={cancelRef} onClick={onCancel} disabled={busy} className="px-4 py-2 text-sm text-[#888] hover:text-white border border-white/10 rounded-lg transition-colors">Cancel</button>
          <button onClick={handleConfirm} disabled={busy} className="px-4 py-2 text-sm text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50">{busy ? "Working…" : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
