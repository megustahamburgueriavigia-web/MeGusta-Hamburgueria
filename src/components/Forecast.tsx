import type { Order } from '../types'
import { useMemo } from 'react'
export function Forecast({ orders }: { orders: Order[] }) {
  const result = useMemo(() => {
    const queue = orders.filter(
      (o) =>
        !o.isRefunded && ['Novo', 'Aceito', 'Em Preparação'].includes(o.status),
    ).length
    const samples = orders
      .filter(
        (o) =>
          o.origin === 'Delivery' &&
          !o.isRefunded &&
          ['Finalizado', 'Arquivado'].includes(o.status),
      )
      .map((o) => {
        const start = Date.parse(o.createdAt || o.acceptedAt || ''),
          send = Date.parse(o.dispatchedAt || ''),
          end = Date.parse(o.completedAt || '')
        return {
          start,
          prep: (send - start) / 60000,
          ride: (end - send) / 60000,
        }
      })
      .filter((o) => o.prep > 0 && o.prep <= 180 && o.ride > 0 && o.ride <= 180)
      .sort((a, b) => b.start - a.start)
      .slice(0, 30)
    const median = (k: 'prep' | 'ride') => {
      const values = samples.map(s => s[k]).sort((a,b) => a-b)
      const middle = Math.floor(values.length / 2)
      return values.length % 2 ? values[middle] : (values[middle-1]+values[middle])/2
    }
    const n = samples.length
    const estimate = (n >= 5 ? median('prep') + median('ride') : 40) + queue * 5
    return { n, queue, min: Math.ceil(estimate / 5) * 5 }
  }, [orders])
  return (
    <div className="rounded-2xl bg-amber-400/10 border border-amber-400/20 p-4 text-sm text-amber-100">
      <strong>
        Próxima entrega · {result.min}–{result.min + 10} min
      </strong>{' '}
      · {result.queue} na fila da cozinha
      <details>
        <summary className="cursor-pointer mt-1">Como calculamos</summary>
        {result.n >= 5
          ? 'Medianas de preparo e trajeto das últimas ' +
            result.n +
            ' entregas válidas.'
          : 'Estimativa inicial de 40 min até haver 5 entregas com horários válidos.'}{' '}
        Somamos 5 min por pedido na fila e uma folga de até 10 min. Confirme a
        distância com o entregador.
      </details>
    </div>
  )
}
