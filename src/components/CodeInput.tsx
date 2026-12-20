import { useEffect, useRef, useState } from 'react';
import { cx } from './ui';

/** Campo de código de 6 dígitos: aceita colar, preenche sozinho pelo SMS/e-mail (one-time-code). */
export function CodeInput({ value, onChange, autoFocus, invalid }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; invalid?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        aria-label="Código de 6 dígitos"
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => {
          const active = focus && (i === value.length || (i === 5 && value.length === 6));
          return (
            <div
              key={i}
              className={cx(
                'grid h-14 place-items-center rounded-2xl border bg-surface-2 text-2xl font-extrabold tabular-nums transition-colors',
                invalid ? 'border-bad' : active ? 'border-brand' : 'border-line',
              )}
            >
              {value[i] ?? (active ? <span className="h-6 w-0.5 animate-pulse bg-brand" /> : '')}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Contagem regressiva até expirar (mm:ss). */
export function useCountdown(expiresAt: number | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  const left = expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0;
  return { left, expired: !!expiresAt && left === 0, label: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` };
}
