import { Management } from './Management'
import { useState } from 'react'
import { interval, periods, totals, type Sales } from '../../lib/sales'
import { formatCurrency } from '../../lib/printer'
const money = (n: number) => formatCurrency(n / 100)
const br = (s: string) => s.split('-').reverse().join('/')
const field =
  'block w-full min-w-0 rounded-xl bg-neutral-800 text-white p-3 mt-1 [color-scheme:dark]'
export default function SalesReport({
  all,
  today,
}: {
  all: Sales
  today: string
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState(periods[0])
  const [date, setDate] = useState('')
  const [end, setEnd] = useState(today)
  const [busy, setBusy] = useState(false)
  const range = interval(mode, date || today, end)
  const [start, last, prev, until] = range || []
  const select = (a: string, b: string) =>
    all.filter((r) => r.date >= a && r.date <= b)
  const rows =
    open && range
      ? select(start, last).sort((a, b) => b.date.localeCompare(a.date))
      : []
  const t = totals(rows)
  const old = totals(open && range ? select(prev, until) : []).net
  const growth = old
    ? (((t.net - old) * 100) / old).toLocaleString('pt-BR', {
        maximumFractionDigits: 1,
      }) + '%'
    : 'Sem base percentual'
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length
  const undated = open ? all.filter((r) => !r.date).length : 0
  const warning = [
    count('Sem confirmação') + ' arquivados sem confirmação no período',
    undated + ' sem data no histórico',
  ]
  const charts = range
    ? ([
        [br(start) + ' a ' + br(last), t.net],
        [br(prev) + ' a ' + br(until), old],
      ] as const)
    : []
  const metrics: [string, number][] = [
    ['Bruto', t.gross],
    ['Estornos (' + count('Estorno') + ')', t.refund],
    ['Líquido', t.net],
    ['Ticket médio', t.ticket],
    ['Cancelamentos (' + count('Cancelamento') + ')', t.canceled],
  ]
  const groups: [string, [string, number][]][] = [
    ['Pagamento', t.payment],
    ['Origem', t.channel],
    ['Produtos • unidades', t.products],
  ]
  async function download(pdf: boolean) {
    setBusy(true)
    try {
      const data: (string | number)[][] = [
        ['Me Gusta • Relatório de vendas', mode],
        ['Período', charts[0][0]],
        ['Vendas líquidas', t.count],
        ...metrics.map(([k, v]) => [k + ' (R$)', v / 100]),
        ['Anterior (R$)', old / 100, charts[1][0]],
        ['Variação', growth],
        ['Excluídos', ...warning],
        ...groups.flatMap(([label, items], i) => [
          [label, i === 2 ? 'Quantidade' : 'R$'],
          ...items.map(([k, v]) => [k, i === 2 ? v : v / 100]),
        ]),
        ['Data', 'Pedido', 'Movimento', 'Origem', 'Pagamento', 'Valor (R$)'],
        ...rows.map(({ o, date, kind, value }) => [
          br(date),
          String(o.id),
          kind,
          o.origin,
          o.paymentMethod || '—',
          value / 100,
        ]),
      ]
      const { exportSales } = await import('../../lib/exportSales')
      await exportSales(data, 'Vendas-' + start + '-' + last, pdf)
    } catch {
      alert('Não foi possível gerar o arquivo. Tente novamente no navegador.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-2xl border border-neutral-800 bg-neutral-950 text-sm text-neutral-200"
    >
      <summary className="cursor-pointer p-4 font-bold text-amber-400">
        Relatório de vendas
      </summary>
      {open && (
        <div className="space-y-4 px-4 pb-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              Período
              <select
                className={field}
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {periods.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="min-w-0">
              {mode === periods[4] ? 'Início' : 'Data de referência'}
              <input
                className={field}
                type="date"
                min="1900-01-01"
                max={today}
                value={date || today}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {mode === periods[4] && (
              <label className="min-w-0">
                Fim
                <input
                  className={field}
                  type="date"
                  max={today}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            )}
          </div>
          {!range ? (
            <p role="alert">Confira as datas de início e fim.</p>
          ) : (
            <>
              <div key={start + last}>
                <Management
                  start={start}
                  last={last}
                  today={today}
                  net={t.net}
                />
              </div>
              <div className="grid gap-2 grid-cols-2 lg:grid-cols-6">
                {[
                  ...metrics.map(([k, v]) => [k, money(v)]),
                  ['Vendas líquidas', String(t.count)],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-xl bg-neutral-900 p-3 break-words"
                  >
                    <small>{k}</small>
                    <strong className="block text-white">{v}</strong>
                  </div>
                ))}
              </div>
              <strong className="block">Faturamento líquido • {growth}</strong>
              {charts.map(([label, v], i) => (
                <div key={label}>
                  <div className="flex flex-wrap justify-between gap-1">
                    <span>
                      {label}
                      {i === 0 && last >= today ? ' · até agora' : ''}
                    </span>
                    <b>{money(v)}</b>
                  </div>
                  <div className="mt-1 rounded bg-neutral-800">
                    <div
                      className={
                        'rounded h-2 ' + (i ? 'bg-slate-400' : 'bg-amber-400')
                      }
                      style={{
                        width: (100 * v) / Math.max(1, t.net, old) + '%',
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-xs text-neutral-400">
                Comparação com o período anterior completo. Horário de Belém,
                semana de segunda a domingo. Estornos descontados na data da
                venda original. Cancelamentos ficam fora do bruto. Valores antes
                de custos e taxas.
              </p>
              {(count('Sem confirmação') > 0 || undated > 0) && (
                <p className="text-amber-300">
                  Fora dos totais • {warning.join(' · ')}
                </p>
              )}
              <div className="grid gap-3 md:grid-cols-3">
                {groups.map(([label, items], i) => (
                  <div
                    key={label}
                    className="max-h-60 overflow-auto rounded-xl bg-neutral-900 p-3"
                  >
                    <b>{label}</b>
                    {!items.length && <p>Sem vendas</p>}
                    {items.map(([k, v]) => (
                      <div
                        className="flex justify-between gap-2 border-t border-neutral-800 py-2"
                        key={k}
                      >
                        <span className="break-all">{k}</span>
                        <span className="shrink-0">
                          {i === 2 ? v : money(v)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <details>
                <summary className="cursor-pointer">
                  Movimentações ({rows.length})
                </summary>
                <div className="max-h-72 overflow-auto">
                  {rows.map(({ o, date, kind, value }) => (
                    <div
                      key={o.id}
                      className="py-2 border-b border-neutral-800"
                    >
                      {br(date)} · #{o.id} · {kind} · {o.origin} ·{' '}
                      {o.paymentMethod} · {money(value)}
                    </div>
                  ))}
                </div>
              </details>
              <div className="flex flex-wrap gap-2">
                {['PDF', 'Excel'].map((k, i) => (
                  <button
                    key={k}
                    disabled={busy}
                    onClick={() => download(!i)}
                    className="rounded-xl bg-amber-400 text-black font-bold px-4 py-2 disabled:opacity-50"
                  >
                    Exportar {k}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </details>
  )
}
