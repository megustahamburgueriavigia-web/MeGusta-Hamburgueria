import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { newRequestId } from '../../lib/storage'
import { formatCurrency } from '../../lib/printer'

export type Cost = {
  id: string | null
  spent: string
  category: string
  description: string
  cents: number
}
type Change = {
  seq: number
  stamp: string
  actor: string | null
  label: string
  area: string
  operation: string
  target: string
  fields: string[] | null
}
type Report = { costs: Cost[]; history: Change[]; backup: string | null }
const areas: Record<string, string> = {
  products: 'Produto',
  orders: 'Pedido',
  categories: 'Categoria',
  tables: 'Mesa',
  cash_closings: 'Fechamento',
  settings: 'Configuração',
  app_users: 'Equipe',
  costs: 'Despesa',
  members:'Adesão à fidelidade', rewards:'Resgate de pontos',
  ingredients: 'Insumo', recipes: 'Ficha técnica', movements: 'Estoque',
}
const actions: Record<string, string> = {
  INSERT: 'Inclusão',
  DELETE: 'Exclusão',
  UPDATE: 'Alteração',
}
const stamp = (value: string) =>
  new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Belem' })
const input =
  'min-w-0 w-full rounded-lg bg-neutral-800 text-white px-3 py-2 [color-scheme:dark]'
const button =
  'rounded-xl bg-neutral-800 px-3 py-2 text-amber-300 font-bold disabled:opacity-50'
const money = (cents: number) => formatCurrency(cents / 100)
export function Management({
  start,
  last,
  today,
  net,
}: {
  start: string
  last: string
  today: string
  net: number
}) {
  const [report, setReport] = useState<Report>()
  const [message, status] = useState('')
  const [search, filter] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const retry = useRef({ key: '', id: '' })
  const current = useRef(0)
  async function load(entry?: object) {
    const id = ++current.current
    setBusy(true)
    status('')
    try {
      const { data, error } = await supabase!.rpc('management_report', {
        first_day: start,
        last_day: last,
        entry: entry || null,
      })
      if (id !== current.current) return
      if (error || !Array.isArray(data?.costs) || !Array.isArray(data?.history))
        throw Error()
      setReport(data)
      if (entry) {
        retry.current = { key: '', id: '' }
        form.current?.reset()
        status('Alteração registrada.')
      }
    } catch {
      if (id === current.current) {
        status(
          'Consulta ou gravação sem confirmação. Atualize e confira os lançamentos antes de repetir.',
        )
        if (!entry) setReport(undefined)
      }
    } finally {
      if (id === current.current) setBusy(false)
    }
  }
  useEffect(() => {
    void load()
    return () => {
      current.current++
    }
  }, [])
  const total = report?.costs.reduce((a, b) => a + b.cents, 0) ?? 0
  const history = report?.history.filter((h) =>
    [h.label, h.actor, areas[h.area], h.target]
      .join(' ')
      .toLowerCase()
      .includes(search.toLowerCase()),
  )
  return (
    <section className="rounded-xl border border-neutral-700 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Despesas e resultado</h3>
        <button className={button} disabled={busy} onClick={() => load()}>
          Atualizar despesas
        </button>
      </div>
      <div role="status">{busy ? 'Consultando…' : message}</div>
      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              Despesas registradas
              <strong className="block text-lg">{money(total)}</strong>
            </div>
            <div>
              Resultado estimado
              <strong
                className={
                  'block text-lg ' +
                  (net < total ? 'text-red-300' : 'text-emerald-300')
                }
              >
                {money(net - total)}
              </strong>
            </div>
          </div>
          <p className="text-xs text-neutral-400">
            Vendas líquidas menos despesas registradas. Inclui despesas do caixa
            na data de fechamento. Lance apenas custos adicionais, inclusive
            insumos, taxas e impostos. Atualize após fechar um turno.
          </p>
          <details>
            <summary className="cursor-pointer font-semibold text-amber-300">
              Lançar despesa
            </summary>
            <form
              ref={form}
              className="grid gap-2 sm:grid-cols-2 mt-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (busy) return
                const fields = new FormData(e.currentTarget)
                const cost = {
                  spent: fields.get('spent'),
                  category: fields.get('category'),
                  description: String(fields.get('description')).trim(),
                  cents: Math.round(
                    Number(String(fields.get('amount')).replace(',', '.')) *
                      100,
                  ),
                }
                if (
                  !cost.description ||
                  !Number.isSafeInteger(cost.cents) ||
                  cost.cents < 1
                )
                  return status('Confira descrição e valor.')
                const key = JSON.stringify(cost)
                if (retry.current.key !== key)
                  retry.current = { key, id: newRequestId() }
                void load({ ...cost, id: retry.current.id, action: 'add' })
              }}
            >
              <label className="min-w-0">
                Data da despesa
                <input
                  className={input}
                  type="date"
                  required
                  name="spent"
                  min={start}
                  max={last < today ? last : today}
                  defaultValue={last < today ? last : today}
                />
              </label>
              <label>
                Categoria
                <select className={input} name="category">
                  {[
                    'Fixa',
                    'Variável',
                    'Insumos',
                    'Impostos',
                    'Taxas',
                    'Pessoal',
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Descrição
                <input
                  className={input}
                  name="description"
                  maxLength={120}
                  required
                />
              </label>
              <label>
                Valor em R$
                <input
                  className={input}
                  name="amount"
                  inputMode="decimal"
                  placeholder="0,00"
                  required
                  pattern="[0-9]{1,7}([.,][0-9]{1,2})?"
                />
              </label>
              <button disabled={busy} className={button}>
                Salvar despesa
              </button>
            </form>
          </details>
          <details>
            <summary className="cursor-pointer">
              Despesas do período ({report.costs.length})
            </summary>
            <div className="max-h-64 overflow-auto">
              {report.costs.map((c, i) => (
                <div
                  key={c.id || i}
                  className="border-t border-neutral-800 py-2 break-words"
                >
                  {c.spent.split('-').reverse().join('/')} · {c.category} ·{' '}
                  {c.description} · {money(c.cents)}{' '}
                  {c.id && (
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            'Cancelar ' +
                              c.description +
                              ' de ' +
                              money(c.cents) +
                              '?',
                          )
                        )
                          void load({ action: 'cancel', id: c.id })
                      }}
                    >
                      Cancelar lançamento
                    </button>
                  )}
                </div>
              ))}
            </div>
          </details>
          <details>
            <summary className="cursor-pointer">
              Histórico de alterações e backup
            </summary>
            <p className="my-3">
              Última cópia interna •{' '}
              {report.backup ? stamp(report.backup) : 'Indisponível'}
            </p>
            <p className="text-xs mb-2">
              Até 300 alterações recentes do período. Horário de Belém. Contas
              compartilhadas identificam o acesso usado.
            </p>
            <input
              className={input}
              aria-label="Filtrar histórico"
              placeholder="Funcionário, área ou pedido"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            <div className="max-h-72 overflow-auto">
              {!history?.length && <p>Sem registros.</p>}
              {history?.map((h) => (
                <div
                  className="py-2 border-b border-neutral-800 break-words"
                  key={h.seq}
                >
                  <b>{h.label}</b> {h.actor?.slice(0, 8)} · {stamp(h.stamp)}
                  <br />
                  {actions[h.operation]} · {areas[h.area]} {h.target}{' '}
                  {h.fields?.join(', ')}
                </div>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  )
}
