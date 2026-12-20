import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, ChevronLeft, Sparkles } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { cx } from '../components/ui';
import { useApp } from '../lib/store';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
}


const QUICK = ['O que pago primeiro?', 'Minhas dívidas cabem na renda?', 'Como sair do vermelho em 6 meses?', 'Vale a pena antecipar parcelas?'];

export default function Assistant() {
  const nav = useNavigate();
  // Conversa mantida só enquanto o app está desbloqueado (nunca salva no aparelho)
  const [msgs, setMsgs] = useState<Msg[]>(() => useApp.getState().chat);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    useApp.setState({ chat: msgs });
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, busy]);

  async function send(content: string) {
    const c = content.trim();
    if (!c || busy) return;
    const next = [...msgs, { role: 'user' as const, content: c }];
    setMsgs(next);
    setText('');
    setBusy(true);
    try {
      const r = await api<{ reply: string }>('/ai/chat', { body: { messages: next.slice(-12) } });
      setMsgs([...next, { role: 'assistant', content: r.reply }]);
    } catch (e) {
      setMsgs([...next, { role: 'assistant', content: e instanceof ApiError ? e.message : 'Não consegui responder agora.' }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col">
      <header className="pt-safe flex items-center gap-2 pb-3">
        <button onClick={() => nav(-1)} className="grid size-10 place-items-center rounded-full bg-surface-2" aria-label="Voltar">
          <ChevronLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-xl font-extrabold">Assistente</h1>
          <p className="text-xs text-muted">Responde com base nas suas dívidas</p>
        </div>
      </header>

      <div className="flex-1 space-y-3 py-2">
        {msgs.length === 0 && (
          <div className="pt-6 text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/15 text-brand-2">
              <Sparkles className="size-7" />
            </div>
            <p className="mt-3 font-semibold">Como posso ajudar?</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button key={q} onClick={() => send(q)} className="rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-medium active:bg-surface-2">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        <AnimatePresence initial={false}>
          {msgs.map((m, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cx('max-w-[85%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed', m.role === 'user' ? 'rounded-br-lg bg-brand text-white' : 'rounded-bl-lg border border-line bg-surface')}>
                {m.content.replace(/\*\*(.+?)\*\*/g, '$1')}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <div className="flex gap-1 px-2 py-3" aria-label="Digitando">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="size-2 rounded-full bg-muted" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.15 }} />
            ))}
          </div>
        )}
        <div ref={end} />
      </div>

      <form
        className="sticky bottom-24 mt-2 flex items-end gap-2 rounded-3xl border border-line bg-surface p-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          placeholder="Pergunte sobre suas finanças"
          className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 outline-none placeholder:text-muted/60"
          aria-label="Mensagem"
        />
        <button type="submit" disabled={!text.trim() || busy} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white transition-opacity disabled:opacity-40" aria-label="Enviar">
          <ArrowUp className="size-5" />
        </button>
      </form>
    </div>
  );
}
