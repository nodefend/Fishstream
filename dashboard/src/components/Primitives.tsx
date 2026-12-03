import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, type LucideIcon } from 'lucide-react';

export function IconTile({ icon: Icon, tone = 'plum' }: { icon: LucideIcon; tone?: string }) {
  return <span className={`icon-tile tile-${tone}`}><Icon size={19} strokeWidth={1.7} aria-hidden="true" /></span>;
}
export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return <div className="section-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div>{action}</div>;
}
export function Progress({ percent, label, tone = 'plum' }: { percent: number; label: string; tone?: string }) {
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={`progress progress-${tone}`}><span style={{ width: `${percent}%` }} /></div>;
}
export function Dialog({ title, description, children, onClose, wide = false }: { title: string; description?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current!;
    node.showModal();
    node.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => { node.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return createPortal(<dialog ref={ref} className={`dialog ${wide ? 'dialog-wide' : ''}`} aria-labelledby="dialog-title" aria-describedby={description ? 'dialog-description' : undefined} onCancel={(event) => { event.preventDefault(); closeRef.current(); }} onKeyDown={(event) => {
    if (event.key !== 'Tab') return;
    const items = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,summary,a[href],[tabindex="0"]')].filter((item) => item.getClientRects().length > 0);
    const first = items[0], last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <header className="dialog-header"><div><p className="eyebrow">FISHSTREAM · MỘT NGÀY VỪA VẶN</p><h2 id="dialog-title" tabIndex={-1} data-autofocus>{title}</h2>{description && <p id="dialog-description">{description}</p>}</div><button className="icon-button" aria-label="Đóng hộp thoại" onClick={onClose}><X size={20} /></button></header>
    <div className="dialog-content">{children}</div>
  </dialog>, document.body);
}
