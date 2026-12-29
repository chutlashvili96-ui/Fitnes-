"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";

type Props = {
  open: boolean;
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteConfirmDialog({ open, message, cancelLabel, confirmLabel, onCancel, onConfirm }: Props) {
  const cancelButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="confirm-dialog" role="alertdialog" aria-modal="true">
      <button type="button" className="dialog-close" onClick={onCancel} aria-label={cancelLabel}><X size={17}/></button>
      <span className="dialog-icon"><AlertTriangle size={20}/></span>
      <h2>{message}</h2>
      <div className="dialog-actions">
        <button ref={cancelButton} type="button" className="secondary-button" onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className="dialog-destructive" onClick={onConfirm}><X size={15}/>{confirmLabel}</button>
      </div>
    </section>
  </div>;
}
