import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Banknote, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { CabecalhoPagina, Carregando, ErroCarregar, EstadoVazio } from '@/components/shared/Pagina'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePermissoes } from '@/hooks/usePermissoes'
import { buscarTodos } from '@/lib/buscarTodos'
import { formatarMoeda, lerNumero } from '@/lib/formatos'
import { supabase } from '@/lib/supabase'

const TIPOS = { saldo_inicial: 'Saldo inicial', entrada: 'Entrada', saida: 'Saída' } as const
const CHAVE_CAIXA = ['caixa-movimentos'] as const

interface MovimentoCaixa {
  id: string
  tipo: keyof typeof TIPOS
  valor: number
  descricao: string
  data: string
}

export function CaixaPage() {
  const { podeGerirRecebiveis } = usePermissoes()
  const [dialogo, setDialogo] = useState<string | null>(null)
  const consulta = useQuery({
    queryKey: CHAVE_CAIXA,
    queryFn: () => buscarTodos<MovimentoCaixa>((de, ate) =>
      supabase.from('caixa_movimentos').select('id, tipo, valor, descricao, data')
        .order('data', { ascending: false }).order('created_at', { ascending: false }).order('id').range(de, ate),
    ),
    enabled: podeGerirRecebiveis,
  })

  if (!podeGerirRecebiveis) return <Navigate to="/ordens-servico" replace />

  const movimentos = consulta.data ?? []
  const temSaldoInicial = movimentos.some((movimento) => movimento.tipo === 'saldo_inicial')
  const saldo = movimentos.reduce((centavos, movimento) =>
    centavos + Math.round(movimento.valor * 100) * (movimento.tipo === 'saida' ? -1 : 1), 0) / 100

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina titulo="Caixa" acoes={consulta.isSuccess && (
        <Button onClick={() => setDialogo(crypto.randomUUID())}>
          <Plus size={16} /> {temSaldoInicial ? 'Registrar movimento' : 'Registrar saldo inicial'}
        </Button>
      )} />
      {consulta.isLoading ? <Carregando /> : consulta.isError ? (
        <ErroCarregar onTentar={() => void consulta.refetch()} />
      ) : movimentos.length === 0 ? (
        <EstadoVazio icone={Banknote} titulo="Seu caixa ainda está sem movimentos" descricao="Registre o saldo inicial para começar." />
      ) : (
        <>
          <div className="rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
            <p className="text-sm text-brand-800">Saldo em caixa</p>
            <p className="text-2xl font-semibold tabular-nums text-brand-900">{formatarMoeda(saldo)}</p>
          </div>
          <ul aria-label="Movimentos do caixa" className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {movimentos.map((movimento) => (
              <li key={movimento.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-900">{movimento.descricao}</p>
                  <p className="text-slate-600">{TIPOS[movimento.tipo]} · {format(parseISO(movimento.data), 'dd/MM/yyyy')}</p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                  {formatarMoeda(movimento.tipo === 'saida' ? -movimento.valor : movimento.valor)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {dialogo && (
        <MovimentoDialog key={dialogo} id={dialogo} inicial={!temSaldoInicial} onFechar={() => setDialogo(null)} />
      )}
    </div>
  )
}

function MovimentoDialog({ id, inicial, onFechar }: { id: string; inicial: boolean; onFechar: () => void }) {
  const queryClient = useQueryClient()
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('entrada')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erroCampo, setErroCampo] = useState('')
  const salvar = useMutation({
    mutationFn: async (valorNumerico: number) => {
      const { error } = await supabase.from('caixa_movimentos').upsert({
        id, tipo: inicial ? 'saldo_inicial' : tipo, valor: valorNumerico,
        descricao: inicial ? TIPOS.saldo_inicial : descricao.trim(),
      }, { onConflict: 'id', ignoreDuplicates: true })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_CAIXA })
      toast.success(inicial ? 'Saldo inicial registrado.' : 'Movimento registrado.')
      onFechar()
    },
    onError: (error: { code?: string }) => {
      if (inicial && error.code === '23505') {
        void queryClient.invalidateQueries({ queryKey: CHAVE_CAIXA })
        toast.info('O saldo inicial já foi registrado nesta oficina.')
        onFechar()
      }
    },
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const texto = valor.trim()
    const numero = lerNumero(texto)
    const formatoValido = /^(?:\d+(?:[,.]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(texto)
    if (!formatoValido || numero === null || numero > 9999999999.99 || (!inicial && numero <= 0)) {
      setErroCampo('Informe um valor em reais com até duas casas decimais.')
      return
    }
    if (!inicial && !descricao.trim()) {
      setErroCampo('Descreva o movimento.')
      return
    }
    setErroCampo('')
    salvar.mutate(numero)
  }

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && !salvar.isPending) onFechar() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{inicial ? 'Registrar saldo inicial' : 'Registrar movimento'}</DialogTitle>
          <DialogDescription>{inicial ? 'Informe quanto já está disponível no caixa da oficina.' : 'Registre dinheiro que entrou ou saiu do caixa.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar}>
          <fieldset className="grid gap-4" disabled={salvar.isPending}>
            {!inicial && (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="caixa-tipo">Tipo</Label>
                  <select id="caixa-tipo" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    value={tipo} onChange={(e) => setTipo(e.target.value === 'saida' ? 'saida' : 'entrada')}>
                    <option value="entrada">Entrada</option>
                    <option value="saida">Saída</option>
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="caixa-descricao">Descrição</Label>
                  <Input id="caixa-descricao" required maxLength={160} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
                </div>
              </>
            )}
            <div className="grid gap-2">
              <Label htmlFor="caixa-valor">Valor (R$)</Label>
              <Input id="caixa-valor" required inputMode="decimal" placeholder="0,00" maxLength={18} value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
          </fieldset>
          {(erroCampo || salvar.isError) && (
            <p role="alert" className="mt-3 text-sm text-danger-700">{erroCampo || 'Não foi possível confirmar o lançamento. Tente novamente.'}</p>
          )}
          <DialogFooter>
            <Button variant="secondary" type="button" onClick={onFechar} disabled={salvar.isPending}>Cancelar</Button>
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Registrando…' : 'Registrar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
