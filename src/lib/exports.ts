import { CATEGORIES, KINDS, dueItemsUntil, addMonths, todayBR, type Debt, type Payment } from '../../shared/finance';

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const csvCell = (v: string | number) => {
  const s = String(v);
  // Evita injeção de fórmulas ao abrir no Excel/Sheets
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function exportCSV(debts: Debt[], payments: Payment[]) {
  const rows = [
    ['Tipo', 'Nome', 'Categoria', 'Modalidade', 'Valor (R$)', 'Parcelas pagas', 'Total parcelas', 'Data'],
    ...debts.map((d) => ['Dívida', d.name, CATEGORIES[d.category].label, KINDS[d.kind], (d.amountCents / 100).toFixed(2).replace('.', ','), d.paidCount, d.installments ?? '', d.firstDue]),
    ...payments.map((p) => ['Pagamento', p.debtName, '', p.onTime ? 'Em dia' : 'Atrasado', (p.amountCents / 100).toFixed(2).replace('.', ','), p.installment, '', new Date(p.paidAt).toISOString().slice(0, 10)]),
  ];
  download(`debitaplus-${todayBR()}.csv`, '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}

/** Gera um .ics com os vencimentos dos próximos 12 meses — abre direto no Calendário do iPhone/Android. */
export function exportICS(debts: Debt[]) {
  const items = dueItemsUntil(debts, addMonths(todayBR(), 12));
  const esc = (s: string) => s.replace(/[\\,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const events = items.map((it) => {
    const d = it.due.replace(/-/g, '');
    // Evento de dia inteiro termina no dia seguinte
    const next = new Date(Date.UTC(+it.due.slice(0, 4), +it.due.slice(5, 7) - 1, +it.due.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    const value = (it.debt.amountCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return [
      'BEGIN:VEVENT',
      `UID:${it.debt.id}-${it.n}@debitaplus.israias.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc(`💸 ${it.debt.name} · ${value}`)}`,
      `DESCRIPTION:${esc(`Parcela ${it.n}${it.debt.installments ? '/' + it.debt.installments : ''} — Débita+`)}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15H', // 9h do dia anterior
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`Amanhã vence: ${it.debt.name}`)}`,
      'END:VALARM',
      'END:VEVENT',
    ].join('\r\n');
  });
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Debita+//PT-BR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Débita+ vencimentos', ...events, 'END:VCALENDAR'].join('\r\n');
  download('debitaplus-vencimentos.ics', ics, 'text/calendar;charset=utf-8');
  return items.length;
}
