import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // showModal focuses the close button; put the cursor in the first field instead.
      d.querySelector<HTMLElement>('.modal-body input:not([type=color]):not([type=file]), .modal-body select')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
      {open && (
        <div className="modal-body">
          <div className="modal-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="x" size={14} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** iOS-style segmented control; the selected thumb slides between options. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  full,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  full?: boolean;
}) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={'segmented' + (full ? ' full' : '')} role="tablist" aria-label={label}>
      <span className="segmented-thumb" style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Inset grouped list section: header above, rounded body, optional footer below. */
export function Group({ title, footer, big, children, action }: { title?: ReactNode; footer?: ReactNode; big?: boolean; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="group">
      {(title || action) && (
        <div className="row between">
          {title && <h2 className={'group-title' + (big ? ' big' : '')}>{title}</h2>}
          {action}
        </div>
      )}
      <div className="group-body">{children}</div>
      {footer && <p className="group-footer">{footer}</p>}
    </section>
  );
}

export function Avatar({ emoji, color, photo, size = 40, label }: { emoji: string; color: string; photo?: string | null; size?: number; label?: string }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.52, background: photo ? undefined : color + '2e' }} role="img" aria-label={label}>
      {photo ? <img src={photo} alt="" /> : emoji}
    </span>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: pct + '%', background: color }} />
    </div>
  );
}

/** Circular progress ring. `value` 0–1; overshoot shows as a full ring. */
export function Ring({ value, color, stroke = 10, track }: { value: number; color: string; stroke?: number; track?: string }) {
  const r = 50 - stroke / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, value));
  return (
    <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="ring-track" strokeWidth={stroke} style={track ? { stroke: track } : undefined} />
      <circle cx="50" cy="50" r={r} className="ring-fill" stroke={color} strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - p)} opacity={p > 0 ? 1 : 0} />
    </svg>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={44} />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}

/** Hours + minutes entry, committed on blur. */
export function DurationInput({ minutes, onChange, label }: { minutes: number; onChange: (m: number) => void; label: string }) {
  const [h, setH] = useState(String(Math.floor(minutes / 60)));
  const [m, setM] = useState(String(minutes % 60));
  useEffect(() => {
    setH(String(Math.floor(minutes / 60)));
    setM(String(minutes % 60));
  }, [minutes]);
  const commit = () => onChange(Math.max(0, Math.min(24 * 7 * 60, (parseInt(h) || 0) * 60 + (parseInt(m) || 0))));
  return (
    <div className="duration-input" role="group" aria-label={label}>
      <input inputMode="numeric" value={h} aria-label={label + ' hours'} onChange={(e) => setH(e.target.value.replace(/\D/g, '').slice(0, 3))} onBlur={commit} />
      <span>h</span>
      <input inputMode="numeric" value={m} aria-label={label + ' minutes'} onChange={(e) => setM(e.target.value.replace(/\D/g, '').slice(0, 2))} onBlur={commit} />
      <span>m</span>
    </div>
  );
}
