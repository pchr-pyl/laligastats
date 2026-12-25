'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/dx/client';

/** Modal panel on the native dialog element: focus stays inside, Escape and a press outside close it. */
export function Sheet({ open, onClose, title, children, side, onPaste }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; side?: boolean; onPaste?: (e: React.ClipboardEvent) => void;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dx-sheet" data-side={side || undefined} aria-label={title} onClose={onClose} onPaste={onPaste} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="dx-sheet-in">
          <div className="dx-sheet-h">
            <h2>{title}</h2>
            <button type="button" className="dx-iconbtn" onClick={onClose} aria-label={t('Close', 'ปิด')}><X size={20} aria-hidden /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
