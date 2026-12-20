import { Hono } from 'hono';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import type { AppEnv } from '../env';
import { requireUnlocked } from '../lib/auth';
import { body, HttpError } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { toDebt, toPayment, type DebtRow, type PaymentRow } from '../lib/db';
import { CATEGORIES, forecast, healthIndex, isFinished, KINDS, nextDue, remainingCents, todayBR } from '../../../shared/finance';

export const ai = new Hono<AppEnv>();
ai.use('*', requireUnlocked);

const SYSTEM = `Você é o assistente financeiro do Débita+, um app brasileiro de controle de dívidas.
Responda em português do Brasil, de forma direta e prática: no máximo 6 frases curtas ou uma lista de até 5 itens.
Use os dados do usuário fornecidos no contexto; não invente números. Valores em reais (R$).
Priorize: evitar atrasos, quitar dívidas com juros mais altos, manter o comprometimento da renda abaixo de 30%.
Não recomende produtos financeiros específicos nem peça dados pessoais (CPF, senhas, cartões).
Se a pergunta fugir de finanças pessoais, diga em uma frase que só ajuda com finanças.`;

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

ai.post('/chat', async (c) => {
  if (!c.env.ANTHROPIC_API_KEY) throw new HttpError(503, 'Assistente indisponível no momento.', 'AI_OFF');
  const { userId } = c.get('auth');
  await rateLimit(c.env, `ai:${userId}`, 40, 86_400_000);
  const { messages } = await body(
    c,
    z.object({
      messages: z
        .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) }))
        .min(1)
        .max(16),
    }),
  );
  if (messages[messages.length - 1].role !== 'user') throw new HttpError(400, 'Mensagem inválida.');

  const [u, d, p] = await Promise.all([
    c.env.DB.prepare('SELECT name, income_cents FROM users WHERE id = ?').bind(userId).first<{ name: string; income_cents: number }>(),
    c.env.DB.prepare('SELECT * FROM debts WHERE user_id = ?').bind(userId).all<DebtRow>(),
    c.env.DB.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY paid_at DESC LIMIT 30').bind(userId).all<PaymentRow>(),
  ]);
  const debts = d.results.map(toDebt);
  const payments = p.results.map(toPayment);
  const health = healthIndex(debts, u?.income_cents ?? 0, payments);
  const open = debts.filter((x) => !isFinished(x));
  const context = [
    `Hoje: ${todayBR()}. Primeiro nome: ${u?.name.split(' ')[0]}.`,
    `Renda mensal: ${u?.income_cents ? brl(u.income_cents) : 'não informada'}.`,
    `Índice de saúde financeira (0-100): ${health.score} (${health.label}); dívidas atrasadas: ${health.overdue}.`,
    `Previsão próximos 3 meses: ${forecast(debts, 3).map((f) => `${f.month}: ${brl(f.cents)}`).join('; ')}.`,
    `Dívidas em aberto (${open.length}):`,
    ...open.slice(0, 40).map(
      (x) =>
        `- ${x.name} [${CATEGORIES[x.category].label}, ${KINDS[x.kind]}] parcela ${brl(x.amountCents)}` +
        (x.installments ? `, ${x.paidCount}/${x.installments} pagas, restante ${brl(remainingCents(x))}` : '') +
        (x.interestMonthly ? `, juros ${x.interestMonthly}% a.m.` : '') +
        `, próximo vencimento ${nextDue(x)}`,
    ),
  ].join('\n');

  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY });
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: [
        { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `Contexto do usuário:\n${context}` },
      ],
      messages,
    } as any);
    if (response.stop_reason === 'refusal') return c.json({ reply: 'Não consigo ajudar com isso. Posso falar sobre suas dívidas e seu orçamento.' });
    const reply = response.content
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('\n')
      .trim();
    return c.json({ reply: reply || 'Não consegui responder agora. Tente reformular.' });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Assistente ocupado. Tente em instantes.', 'AI_BUSY');
    if (err instanceof Anthropic.APIError) throw new HttpError(502, 'Assistente indisponível no momento.', 'AI_ERROR');
    throw err;
  }
});
