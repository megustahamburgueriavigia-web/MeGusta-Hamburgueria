import { useState, useEffect, useRef } from 'react'
import type { Sales } from '../../lib/sales'
import { totals, interval, periods } from '../../lib/sales'
import type { Entregador, Order } from '../../types'
import { formatCurrency as brl } from '../../lib/printer'
import { supabase } from '../../lib/supabase'
import { newRequestId } from '../../lib/storage'
import type { Report } from './Inventory'
import type { Cost } from './Management'
import { Forecast } from '../Forecast'

const box =
  'bg-[#171717] rounded-2xl border border-white/10 p-4 sm:p-5 space-y-3 min-w-0'
const field =
  'block bg-black text-white p-3 border border-white/15 rounded-xl w-full min-w-0 [color-scheme:dark]'
const btn =
  'bg-amber-400 text-black font-bold rounded-xl px-4 py-3 disabled:opacity-50'
const cash = (v: number) => brl(v / 100)
function Loyalty() {
  const [phone, tel] = useState(''),
    [msg, say] = useState(''),
    [busy, wait] = useState(false)
  const [info, show] = useState<{
    registered: boolean
    balance: number
    earned: number
    used: number
    history: { points: number; note: string; stamp: string }[]
  } | null>(null)
  const retry = useRef(newRequestId())
  async function call(action: string, form?: HTMLFormElement) {
    wait(true)
    say('')
    try {
      const { data, error } = await supabase!.rpc('owner_points', {
        entry: {
          phone,
          action,
          id: retry.current,
          ...(form ? Object.fromEntries(new FormData(form)) : {}),
        },
      })
      if (error) throw error
      show(data)
      retry.current = newRequestId()
      if (action === 'redeem') {
        form?.reset()
        say('Resgate registrado.')
      }
    } catch {
      say('Confira o telefone, o saldo e a conexão. Consulte antes de repetir.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className={box}>
      <h3 className="text-lg font-bold">Fidelidade</h3>
      <p>
        Um ponto por pedido finalizado com este telefone após adesão. Estornos
        retiram pontos. Confirme a identidade do cliente antes do resgate.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          call('lookup')
        }}
      >
        <input
          aria-label="Telefone com DDD"
          placeholder="Telefone com DDD"
          required
          type="tel"
          disabled={busy}
          className={field}
          value={phone}
          onChange={(e) => {
            tel(e.target.value)
            show(null)
            say('')
          }}
        />
        <button disabled={busy} className={btn}>
          Consultar
        </button>
      </form>
      {info &&
        (info.registered ? (
          <>
            <p className="text-amber-300 text-lg">
              {info.balance} pontos disponíveis
            </p>
            <p>
              {info.earned} acumulados · {info.used} resgatados
            </p>
            {info.balance > 0 && (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (
                    confirm(
                      'Registrar benefício entregue? O valor do pedido permanece igual.',
                    )
                  )
                    call('redeem', e.currentTarget)
                }}
              >
                <input
                  className={field}
                  type="number"
                  name="points"
                  min="1"
                  max={info.balance}
                  placeholder="Pontos a resgatar"
                  required
                />
                <input
                  className={field}
                  name="note"
                  placeholder="Benefício entregue"
                  required
                  maxLength={90}
                />
                <button disabled={busy} className={btn}>
                  Registrar resgate
                </button>
              </form>
            )}
            {info.history.map((h) => (
              <p key={h.stamp}>
                {new Date(h.stamp).toLocaleDateString('pt-BR')} · {h.note} (−
                {h.points})
              </p>
            ))}
          </>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              call('join', e.currentTarget)
            }}
          >
            <label className="block">
              <input type="checkbox" name="consent" value="true" required />{' '}
              Cliente autorizou cadastrar o telefone para acumular pontos.
            </label>
            <button disabled={busy} className={btn}>
              Ativar fidelidade
            </button>
          </form>
        ))}
      <p role="status">{msg}</p>
    </section>
  )
}

export function Owner({
  orders,
  all,
  today,
  drivers = [],
}: {
  orders: Order[]
  all: Sales
  today: string
  drivers?: Entregador[]
}) {
  const [mode, period] = useState(periods[0]),
    [date, pick] = useState(today),
    [end, until] = useState(today),
    [revision, refresh] = useState(0)
  const [report, set] = useState<{
      stock: Report
      costs: Cost[]
      prior: Cost[]
    } | null>(null),
    [error, warn] = useState(false)
  const [start, last, prev, stop] = interval(mode, date, end) || []
  useEffect(() => {
    let active = true
    set(null)
    warn(false)
    if (!start) return
    async function load() {
      try {
        const [i, a, b] = await Promise.all([
          supabase!.rpc('inventory', { entry: null }),
          ...[
            [start, last],
            [prev, stop],
          ].map(([first_day, last_day]) =>
            supabase!.rpc('management_report', {
              first_day,
              last_day,
              entry: null,
            }),
          ),
        ])
        if (
          i.error ||
          a.error ||
          b.error ||
          !i.data?.ingredients ||
          !a.data?.costs ||
          !b.data?.costs
        )
          throw Error()
        if (active)
          set({ stock: i.data, costs: a.data.costs, prior: b.data.costs })
      } catch {
        if (active) warn(true)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [start, last, prev, stop, revision])
  const rows = all.filter((r) => r.date >= start && r.date <= last)
  const t = totals(rows),
    old = totals(all.filter((r) => r.date >= prev && r.date <= stop))
  const sum = (rows: Cost[]) => rows.reduce((s, r) => s + Number(r.cents), 0)
  const spent = sum(report?.costs || []),
    profit = t.net - spent,
    previous = old.net - sum(report?.prior || [])
  const week = new Date(Date.parse(today) - 6 * 86400000)
    .toISOString()
    .slice(0, 10)
  const demand = new Map<number, number>()
  for (const r of all)
    if (r.kind === 'Venda' && r.date >= week && r.date <= today)
      for (const item of r.o.items || [])
        demand.set(item.id, (demand.get(item.id) || 0) + item.quantity)
  const shopping = (report?.stock.ingredients || [])
    .map((i) => {
      const usage = report!.stock.recipes
        .filter((r) => r.ingredient === i.id)
        .reduce((s, r) => s + r.qty * (demand.get(r.product) || 0), 0)
      const packs = Math.max(
        i.balance <= i.minimum ? 1 : 0,
        Math.ceil((usage + i.minimum - i.balance - 1e-8) / i.pack),
      )
      return {
        ...i,
        packs,
        days: usage ? Math.max(0, Math.floor((i.balance * 7) / usage)) : null,
        subtotal: packs * i.price,
      }
    })
    .filter((i) => i.packs > 0)
  const budget = shopping.reduce((s, i) => s + i.subtotal, 0)
  const team = drivers.map((d) => {
    const done = rows.filter(
      (r) => r.kind === 'Venda' && r.o.entregadorId === d.id,
    )
    const times = done
      .map(
        ({ o }) =>
          (Date.parse(o.completedAt || '') - Date.parse(o.dispatchedAt || '')) /
          60000,
      )
      .filter((v) => v > 0)
    return [
      d.name,
      done.length,
      times.length
        ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' min'
        : 'Sem horário',
    ] as const
  })
  async function download(pdf: boolean) {
    if (!report) return
    try {
      const { exportSales } = await import('../../lib/exportSales')
      await exportSales(
        [
          ['Me Gusta - Central do Proprietário'],
          [start, last],
          ['Vendas líquidas', t.net / 100],
          ['Despesas', spent / 100],
          ['Resultado estimado', profit / 100],
          ['Resultado anterior', previous / 100],
          [prev, stop],
          ['Estornos', t.refund / 100],
          ['Cancelamentos', t.canceled / 100],
          ['Data', 'Categoria', 'Despesa', 'R$'],
          ...report.costs.map((c) => [
            c.spent,
            c.category,
            c.description,
            c.cents / 100,
          ]),
          ['Entregador', 'Entregas', 'Trajeto médio'],
          ...team.map((r) => [...r]),
          ['Reposição atual', today],
          ['Insumo', 'Pacotes', 'R$'],
          ...shopping.map((i) => [i.name, i.packs, i.subtotal]),
          ['Total previsto', budget],
        ],
        'Central-' + start + '-' + last,
        pdf,
      )
    } catch {
      alert('Não foi possível exportar. Tente novamente.')
    }
  }
  return (
    <div className="space-y-4 text-sm text-neutral-300">
      <section className={box}>
        <h2 className="text-2xl font-bold text-white">
          Central do Proprietário
        </h2>
        <div className="flex flex-wrap gap-2 items-end">
          <label>
            Período
            <select
              className={field}
              value={mode}
              onChange={(e) => period(e.target.value)}
            >
              {periods.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Referência
            <input
              type="date"
              className={field}
              value={date}
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          {mode === periods[4] && (
            <label>
              Fim
              <input
                className={field}
                type="date"
                value={end}
                onChange={(e) => until(e.target.value)}
              />
            </label>
          )}
          <button className={btn} onClick={() => refresh(revision + 1)}>
            Atualizar
          </button>
        </div>
        {!start ? (
          'Confira as datas.'
        ) : error ? (
          'Falha ao consultar. Clique em Atualizar.'
        ) : !report ? (
          'Consultando…'
        ) : (
          <>
            <p>
              {start} a {last} · {t.count} vendas
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                ['Vendas líquidas', cash(t.net)],
                ['Despesas', cash(spent)],
                ['Lucro estimado', cash(profit)],
              ].map(([label, value]) => (
                <div className="bg-black/40 rounded-xl p-4" key={label}>
                  {label}
                  <strong className="block text-xl text-white">{value}</strong>
                </div>
              ))}
            </div>
            <p className="text-amber-300">
              Variação de {cash(profit - previous)} sobre {cash(previous)} no
              período anterior ({prev} a {stop}).
            </p>
            <p>
              Desconta as despesas lançadas em Gestão e nos fechamentos. Inclua
              insumos, taxas, impostos e entregas uma única vez. Fichas técnicas
              não geram despesas. Valores incompletos se faltarem lançamentos.
            </p>
            <div className="flex gap-2">
              <button className={btn} onClick={() => download(true)}>
                Baixar PDF
              </button>
              <button className={btn} onClick={() => download(false)}>
                Baixar Excel
              </button>
            </div>
          </>
        )}
      </section>
      <Forecast orders={orders} />
      <section className={box}>
        <h3 className="text-lg font-bold">Entregadores no período</h3>
        {team.length
          ? team.map(([name, n, time], i) => (
              <p key={i}>
                {name} · {n} entregas · {time}
              </p>
            ))
          : 'Sem entregadores cadastrados.'}
      </section>
      {report && (
        <section className={box}>
          <h3 className="text-lg font-bold">
            Lista de compras de hoje · {brl(budget)}
          </h3>
          <p>
            Projeta mais 7 dias com as vendas dos últimos 7 dias e as fichas
            atuais, preservando o mínimo. No limite, sugere ao menos uma
            embalagem. Confira adicionais, perdas e produtos sem ficha.
          </p>
          {shopping.length
            ? shopping.map((i) => (
                <div className="border-t border-white/10 pt-2" key={i.id}>
                  <strong className="text-white">
                    {i.name} · {i.packs} × {i.pack} {i.unit} · {brl(i.subtotal)}
                  </strong>
                  <p>
                    Saldo {i.balance} {i.unit} ·{' '}
                    {i.days === null
                      ? 'Sem consumo estimado'
                      : i.days + ' dias de cobertura'}
                  </p>
                </div>
              ))
            : report.stock.ingredients.length
              ? 'Sem reposição prevista.'
              : 'Cadastre insumos na aba Estoque.'}
        </section>
      )}
      <Loyalty />
    </div>
  )
}
