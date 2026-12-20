import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Plus, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { CabecalhoPagina, CampoBusca, Carregando, ErroCarregar, EstadoVazio } from '@/components/shared/Pagina'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { usePermissoes } from '@/hooks/usePermissoes'
import { buscarTodos } from '@/lib/buscarTodos'
import { correspondeBusca, formatarMoeda, lerNumero, numeroParaCampo } from '@/lib/formatos'
import { supabase } from '@/lib/supabase'

const CHAVE = ['contas-pagar'] as const
const DATA_LOCAL = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
const hoje = () => DATA_LOCAL.format(new Date())
const dataBr = (data: string) => format(parseISO(data), 'dd/MM/yyyy')

interface Conta {
  id: string
  favorecido: string
  descricao: string
  competencia: string
  vencimento: string | null
  valor: number
  desconto: number
  observacao: string
  despesa_mensal_id: string | null
  pago_em: string | null
  valor_pago: number | null
}

export function ContasPagarPage() {
  const { podeGerirRecebiveis } = usePermissoes()
  const [mes, setMes] = useState('')
  const [busca, setBusca] = useState('')
  const [verPagas, setVerPagas] = useState(false)
  const [dialogo, setDialogo] = useState<{ id: string; conta?: Conta } | null>(null)
  const consulta = useQuery({
    queryKey: [...CHAVE, mes],
    queryFn: async () => {
      const competencia = `${mes || hoje().slice(0, 7)}-01`
      const { error } = await supabase.rpc('gerar_contas_mensais', { p_mes: competencia })
      if (error) throw error
      return buscarTodos<Conta>((de, ate) => {
        const query = supabase.from('contas_pagar')
          .select('id, favorecido, descricao, competencia, vencimento, valor, desconto, observacao, despesa_mensal_id, pago_em, valor_pago')
        return (mes ? query.eq('competencia', competencia) : query)
          .order('competencia').order('vencimento', { nullsFirst: false }).order('id').range(de, ate)
      })
    },
    enabled: podeGerirRecebiveis,
  })
  if (!podeGerirRecebiveis) return <Navigate to="/ordens-servico" replace />

  const dataAtual = hoje()
  const contas = (consulta.data ?? []).filter((conta) =>
    (verPagas || !conta.pago_em) && correspondeBusca(busca, [conta.favorecido, conta.descricao, conta.observacao]),
  )
  const total = contas.reduce((centavos, conta) => centavos + (conta.pago_em ? 0 : Math.round(conta.valor * 100)), 0) / 100

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina titulo="Contas a pagar" acoes={
        <Button onClick={() => setDialogo({ id: crypto.randomUUID() })}><Plus size={16} /> Nova conta</Button>
      } />
      <div className="flex flex-wrap items-end gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Favorecido ou descrição…" />
        <div className="grid gap-1">
          <Label htmlFor="competencia-pagar">Mês</Label>
          <Input id="competencia-pagar" type="month" min="2000-01" max="2100-12" value={mes} onChange={(e) => {
            if (!e.target.value || e.target.validity.valid) setMes(e.target.value)
          }} />
        </div>
        {mes && <Button variant="secondary" onClick={() => setMes('')}>Todos os meses lançados</Button>}
        <label className="flex h-10 items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={verPagas} onChange={(e) => setVerPagas(e.target.checked)} /> Incluir pagas
        </label>
      </div>
      {consulta.isLoading ? <Carregando /> : consulta.isError ? <ErroCarregar onTentar={() => void consulta.refetch()} />
        : contas.length === 0 ? <EstadoVazio icone={Receipt} titulo="Nenhuma conta encontrada" /> : (
          <>
            <div className="rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
              <p className="text-sm text-brand-800">Valor em aberto na lista, antes dos descontos</p>
              <p className="text-xl font-semibold tabular-nums text-brand-900">{formatarMoeda(total)}</p>
            </div>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {contas.map((conta) => (
                <li key={conta.id} className="grid grid-cols-2 gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-6">
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <p className="break-words font-semibold text-slate-900">{conta.favorecido}</p>
                    <p className="break-words text-slate-600">{conta.descricao}{conta.despesa_mensal_id && ` · ${format(parseISO(conta.competencia), 'MM/yyyy')}`}</p>
                    {conta.observacao && <p className="break-words text-xs text-slate-600">{conta.observacao}</p>}
                    {conta.desconto > 0 && conta.vencimento && (
                      <p className="text-xs text-slate-600">Desconto de {formatarMoeda(conta.desconto)} até {dataBr(conta.vencimento)}</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-600">{conta.vencimento ? `Vencimento ${dataBr(conta.vencimento)}` : 'Vencimento a definir'}</p>
                    {conta.pago_em ? <p className="text-success-700">Paga em {dataBr(conta.pago_em)}</p>
                      : conta.vencimento && conta.vencimento < dataAtual ? <p className="text-danger-600">Vencida</p>
                      : <p className="text-slate-500">Em aberto</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1 text-right">
                    <span className="font-semibold tabular-nums text-slate-900">{formatarMoeda(conta.valor_pago ?? conta.valor)}</span>
                    {!conta.pago_em && (
                      <button type="button" className="text-sm font-medium text-brand-700 hover:underline"
                        onClick={() => setDialogo({ id: conta.id, conta })}>Registrar pagamento</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      {dialogo && <ContaDialog key={dialogo.id} {...dialogo} onFechar={() => setDialogo(null)} />}
    </div>
  )
}

function ContaDialog({ id, conta, onFechar }: { id: string; conta?: Conta; onFechar: () => void }) {
  const [mensal, setMensal] = useState(false)
  const [favorecido, setFavorecido] = useState('')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState(conta ? numeroParaCampo(conta.valor) : '')
  const [data, setData] = useState(conta ? hoje() : '')
  const [mesInicio, setMesInicio] = useState(hoje().slice(0, 7))
  const [dia, setDia] = useState('')
  const [erro, setErro] = useState('')
  const client = useQueryClient()
  const salvar = useMutation({
    mutationFn: async (quantia: number) => {
      if (conta) {
        const { data: registro, error } = await supabase.from('contas_pagar')
          .update({ pago_em: data, valor_pago: quantia }).eq('id', conta.id).is('pago_em', null).select('id').maybeSingle()
        if (error) throw error
        return registro ? 'Pagamento registrado.' : 'A situação da conta mudou. A lista foi atualizada.'
      }

      const operacao = mensal
        ? supabase.from('despesas_mensais').upsert({
          id, descricao: descricao.trim(), valor: quantia, mes_inicio: `${mesInicio}-01`, dia_vencimento: dia ? Number(dia) : null,
        }, { onConflict: 'id', ignoreDuplicates: true })
        : supabase.from('contas_pagar').upsert({
          id, favorecido: favorecido.trim(), descricao: descricao.trim(),
          competencia: `${data.slice(0, 7)}-01`, vencimento: data, valor: quantia,
        }, { onConflict: 'id', ignoreDuplicates: true })
      const { error } = await operacao
      if (error) throw error
      return mensal ? 'Despesa mensal cadastrada.' : 'Conta cadastrada.'
    },
    onSuccess: (mensagem) => {
      void client.invalidateQueries({ queryKey: CHAVE })
      toast.success(mensagem)
      onFechar()
    },
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const texto = valor.trim()
    const moedaValida = /^(?:\d+(?:[,.]\d{1,2})?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/.test(texto)
    const quantia = lerNumero(texto)
    if (!moedaValida || quantia === null || quantia <= 0 || quantia > 9999999999.99) {
      setErro('Informe um valor em reais maior que zero.')
      return
    }
    if (!conta && (!descricao.trim() || (!mensal && !favorecido.trim()))) {
      setErro('Informe os dados da conta.')
      return
    }
    setErro('')
    salvar.mutate(quantia)
  }

  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && !salvar.isPending) onFechar() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{conta ? 'Registrar pagamento' : 'Nova conta'}</DialogTitle>
          {conta && <DialogDescription>Confirme o valor já pago a {conta.favorecido}. O registro é feito em Contas a pagar.</DialogDescription>}
        </DialogHeader>
        <form onSubmit={enviar}>
          <fieldset className="grid gap-3" disabled={salvar.isPending}>
            {!conta && (
              <>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={mensal} onChange={(e) => setMensal(e.target.checked)} /> Repetir todo mês
                </label>
                {!mensal && <div className="grid gap-1">
                  <Label htmlFor="pagar-favorecido">Favorecido</Label>
                  <Input id="pagar-favorecido" required maxLength={160} value={favorecido} onChange={(e) => setFavorecido(e.target.value)} />
                </div>}
                <div className="grid gap-1">
                  <Label htmlFor="pagar-descricao">{mensal ? 'Nome da despesa mensal' : 'Descrição'}</Label>
                  <Input id="pagar-descricao" required maxLength={160} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
                </div>
              </>
            )}
            <div className="grid gap-1">
              <Label htmlFor="pagar-valor">{conta ? 'Valor pago (R$)' : 'Valor (R$)'}</Label>
              <Input id="pagar-valor" required inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
            {mensal ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1">
                  <Label htmlFor="pagar-inicio">Primeiro mês</Label>
                  <Input id="pagar-inicio" required type="month" min="2000-01" max="2100-12" value={mesInicio} onChange={(e) => setMesInicio(e.target.value)} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="pagar-dia">Dia do vencimento (opcional)</Label>
                  <Input id="pagar-dia" type="number" min="1" max="31" step="1" value={dia} onChange={(e) => setDia(e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="grid gap-1">
                <Label htmlFor="pagar-data">{conta ? 'Data do pagamento' : 'Vencimento'}</Label>
                <Input id="pagar-data" required type="date" min="2000-01-01" max={conta ? hoje() : '2100-12-31'} value={data} onChange={(e) => setData(e.target.value)} />
              </div>
            )}
          </fieldset>
          {(erro || salvar.isError) && <p role="alert" className="mt-3 text-sm text-danger-700">{erro || 'Não foi possível confirmar o registro. Tente de novo.'}</p>}
          <DialogFooter>
            <Button variant="secondary" type="button" onClick={onFechar} disabled={salvar.isPending}>Cancelar</Button>
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
