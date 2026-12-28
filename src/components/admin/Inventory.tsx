import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { newRequestId } from '../../lib/storage'
import { formatCurrency as money } from '../../lib/printer'
import type { Product } from '../../types'

export type Ingredient = {
  id: string
  name: string
  unit: string
  pack: number
  price: number
  minimum: number
  balance: number
}
export type Report = {
  ingredients: Ingredient[]
  recipes: { ingredient: string; product: number; qty: number }[]
  moves: {
    id: string
    ingredient: string
    delta: number
    reason: string
    sale: number | null
    stamp: string
  }[]
}
const box = 'rounded-2xl border border-neutral-800 bg-neutral-900 p-4 space-y-3'
const field =
  'block w-full min-w-0 bg-black border border-neutral-700 rounded-lg p-2 text-white'
const btn =
  'rounded-lg bg-amber-400 px-4 py-2 text-black font-bold disabled:opacity-40'
const num = (v: number) =>
  v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
export function Inventory({ products }: { products: Product[] }) {
  const [data, set] = useState<Report>({
    ingredients: [],
    recipes: [],
    moves: [],
  })
  const [edit, select] = useState('')
  const [pid, choose] = useState(0)
  const [draft, change] = useState<Record<string, string>>({})
  const [busy, wait] = useState(false)
  const [msg, say] = useState('')
  const request = useRef(new Map<string, string>())
  function movementId(form: FormData) {
    const key = JSON.stringify(Object.fromEntries(form))
    if (!request.current.has(key)) request.current.set(key, newRequestId())
    return request.current.get(key)
  }
  const lock = useRef(false)
  async function run(entry?: object) {
    if (lock.current) return
    lock.current = true
    wait(true)
    say('')
    try {
      const { data, error } = await supabase.rpc('inventory', {
        entry: entry ?? null,
      })
      if (error) throw error
      set(data)
      if (entry) {
        say('Salvo com sucesso.')
        if ('kind' in entry && entry.kind === 'move') request.current.clear()
      }
      return true
    } catch (e) {
      say(
        (e as any)?.code === '23505'
          ? 'Já existe um insumo com esse nome.'
          : 'Não foi possível confirmar a operação. Confira os dados e atualize o estoque.',
      )
      return false
    } finally {
      lock.current = false
      wait(false)
    }
  }
  useEffect(() => {
    void run()
  }, [])
  const list = data.ingredients
  const current = list.find((i) => i.id === edit)
  const low = list.filter((i) => i.balance <= i.minimum)
  const product = products.find((p) => p.id === pid)
  const lines = list.filter((i) => Number(draft[i.id]) > 0)
  const cost = lines.reduce(
    (s, i) => s + (Number(draft[i.id]) * i.price) / i.pack,
    0,
  )
  const price = product?.price || 0
  return (
    <div className="space-y-4 text-neutral-200 text-sm">
      <section className={box}>
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <h2 className="text-xl font-bold">Estoque e produção</h2>
          <button className={btn} disabled={busy} onClick={() => run()}>
            Atualizar saldos
          </button>
        </div>
        <p>
          Cadastre os insumos, registre a contagem inicial em Entrada e monte
          uma ficha por produto. Use sempre a mesma unidade. Para 1 kg, informe
          1000 g.
        </p>
        <p className="text-amber-300 font-bold">
          {low.length} no mínimo ou abaixo · {data.ingredients.length}{' '}
          cadastrados
        </p>
        {list.map((i) => (
          <div
            key={i.id}
            className="flex flex-wrap justify-between gap-2 border-t border-white/10 pt-2 items-center break-all"
          >
            <div>
              <strong>{i.name}</strong> ·{' '}
              <span
                className={
                  i.balance <= i.minimum
                    ? 'text-orange-400'
                    : 'text-emerald-300'
                }
              >
                {num(i.balance)} {i.unit}
              </span>
              <p className="text-neutral-400">
                Mín. {num(i.minimum)} {i.unit} · {money(i.price)} por{' '}
                {num(i.pack)} {i.unit}
              </p>
            </div>
            <button
              className="text-amber-300"
              onClick={() => {
                select(i.id)
                requestAnimationFrame(() =>
                  document
                    .getElementById('edit-ingredient')
                    ?.scrollIntoView({ block: 'center' }),
                )
              }}
            >
              Editar insumo
            </button>
          </div>
        ))}
      </section>
      <div className="grid md:grid-cols-2 gap-4">
        <form
          key={edit}
          id="edit-ingredient"
          className={box}
          onSubmit={async (e) => {
            e.preventDefault()
            const f = e.currentTarget
            if (
              await run({
                ...Object.fromEntries(new FormData(f)),
                kind: 'ingredient',
                id: edit || newRequestId(),
                unit: current?.unit || new FormData(f).get('unit'),
              })
            ) {
              select('')
              f.reset()
            }
          }}
        >
          <h3 className="font-bold text-lg">
            {current ? 'Editar insumo' : 'Novo insumo'}
          </h3>
          <label className="block">
            Nome
            <input
              className={field}
              name="name"
              required
              maxLength={80}
              defaultValue={current?.name}
            />
          </label>
          <label className="block">
            Unidade
            <select
              className={field}
              name="unit"
              defaultValue={current?.unit}
              disabled={!!current}
            >
              <option>g</option>
              <option>ml</option>
              <option>un</option>
            </select>
          </label>
          <label className="block">
            Quantidade por embalagem
            <input
              className={field}
              type="number"
              name="pack"
              required
              min=".001"
              step=".001"
              defaultValue={current?.pack}
            />
          </label>
          <label className="block">
            Preço da embalagem (R$)
            <input
              className={field}
              type="number"
              name="price"
              required
              min=".01"
              step=".01"
              defaultValue={current?.price}
            />
          </label>
          <label className="block">
            Estoque mínimo
            <input
              className={field}
              type="number"
              name="minimum"
              required
              min="0"
              step=".001"
              defaultValue={current?.minimum ?? 0}
            />
          </label>
          <button className={btn} disabled={busy}>
            Salvar insumo
          </button>{' '}
          {current && (
            <button type="button" onClick={() => select('')}>
              Cancelar
            </button>
          )}
        </form>
        <form
          className={box}
          onSubmit={async (e) => {
            e.preventDefault()
            const f = e.currentTarget,
              d = new FormData(f)
            if (
              await run({
                kind: 'move',
                id: movementId(d),
                ingredient: d.get('ingredient'),
                delta: Number(d.get('qty')) * Number(d.get('sign')),
                reason: d.get('reason'),
              })
            )
              f.reset()
          }}
        >
          <h3 className="font-bold text-lg">Movimentar estoque</h3>
          <label className="block">
            Insumo
            <select className={field} name="ingredient" required>
              {list.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
            </select>
          </label>
          <select aria-label="Movimento" name="sign" className={field}>
            <option value="1">Entrada</option>
            <option value="-1">Saída</option>
          </select>
          <label className="block">
            Quantidade movimentada
            <input
              className={field}
              type="number"
              name="qty"
              required
              min=".001"
              step=".001"
            />
          </label>
          <label className="block">
            Motivo
            <input
              className={field}
              name="reason"
              required
              maxLength={120}
              placeholder="Contagem inicial, compra ou perda"
            />
          </label>
          <button disabled={busy || !list.length} className={btn}>
            Registrar movimento
          </button>
          <p>
            O registro altera apenas o saldo físico. Lance a despesa em Gestão
            uma única vez.
          </p>
        </form>
      </div>
      <form
        className={box}
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            !lines.length &&
            !confirm('Remover a ficha e interromper as baixas deste produto?')
          )
            return
          await run({
            kind: 'recipe',
            product: pid,
            lines: lines.map((i) => ({
              ingredient: i.id,
              qty: Number(draft[i.id]),
            })),
          })
        }}
      >
        <h3 className="font-bold text-lg">Ficha técnica por unidade</h3>
        <p>
          Ao finalizar uma venda, o sistema desconta os insumos cadastrados.
          Adicionais e escolhas variáveis do combo exigem ajuste manual. Deixe
          em branco para excluir um insumo da ficha.
        </p>
        <select
          aria-label="Produto da ficha"
          className={field}
          required
          value={pid || ''}
          onChange={(e) => {
            const id = Number(e.target.value)
            choose(id)
            change(
              Object.fromEntries(
                data.recipes
                  .filter((r) => r.product === id)
                  .map((r) => [r.ingredient, String(r.qty)]),
              ),
            )
          }}
        >
          <option value="">Selecione um produto</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ·{' '}
              {data.recipes.some((r) => r.product === p.id)
                ? 'Com ficha'
                : 'Sem ficha'}
            </option>
          ))}
        </select>
        {product && (
          <>
            {list.map((i) => (
              <label
                key={i.id}
                className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center break-all"
              >
                {i.name} ({i.unit})
                <input
                  className={field}
                  type="number"
                  min="0"
                  step=".001"
                  placeholder="0"
                  value={draft[i.id] ?? ''}
                  onChange={(e) => change({ ...draft, [i.id]: e.target.value })}
                />
                {money((Number(draft[i.id] || 0) * i.price) / i.pack)}
              </label>
            ))}
            {lines.length > 0 && (
              <div className="bg-black p-3 rounded-xl space-y-1">
                <p>
                  Venda {money(price)} · Custo {money(cost)}
                </p>
                <strong
                  className={
                    price > cost ? 'text-emerald-300' : 'text-orange-400'
                  }
                >
                  Margem estimada {money(price - cost)}{' '}
                  {price > 0 &&
                    '(' + num(((price - cost) * 100) / price) + '%)'}
                </strong>
                <p>
                  Capacidade atual de{' '}
                  {Math.max(
                    0,
                    Math.min(
                      ...lines.map((i) =>
                        Math.floor(
                          (i.balance * 1000) /
                            Math.round(Number(draft[i.id]) * 1000),
                        ),
                      ),
                    ),
                  )}{' '}
                  unidades
                </p>
                <p className="text-neutral-400">
                  Estimativa pelo preço de cardápio e custo atual dos insumos.
                  Exclui despesas, descontos e taxas.
                </p>
              </div>
            )}
            <button
              className={btn}
              disabled={
                busy ||
                (!lines.length && !data.recipes.some((r) => r.product === pid))
              }
            >
              {lines.length ? 'Salvar ficha' : 'Remover ficha'}
            </button>
          </>
        )}
      </form>
      <section className={box}>
        <h3 className="font-bold text-lg">Últimos 50 movimentos</h3>
        {data.moves.map((m) => {
          const i = list.find((i) => i.id === m.ingredient)
          return (
            <p key={m.id} className="break-words">
              {new Date(m.stamp).toLocaleString('pt-BR', {
                timeZone: 'America/Belem',
              })}{' '}
              · {i?.name}{' '}
              <strong>
                {m.delta > 0 ? '+' : ''}
                {num(m.delta)} {i?.unit}
              </strong>{' '}
              · {m.reason} {m.sale && '#' + m.sale}
            </p>
          )
        })}
      </section>
      {(busy || msg) && (
        <div
          role="status"
          className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-md bg-white text-black p-3 rounded-xl shadow-lg"
        >
          {busy ? 'Atualizando…' : msg}{' '}
          {!busy && (
            <button className="font-bold float-right" onClick={() => say('')}>
              Fechar
            </button>
          )}
        </div>
      )}
    </div>
  )
}
