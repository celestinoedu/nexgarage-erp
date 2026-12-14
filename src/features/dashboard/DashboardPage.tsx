import * as React from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Boxes,
  Car,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  Wallet,
  Loader2,
  Package,
  Truck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useProfile } from '@/hooks/useProfile'
import { usePermissoes } from '@/hooks/usePermissoes'
import { formatarMoeda, formatarQuantidade } from '@/lib/formatos'
import { STATUS_OS_ENCERRADOS, estoqueBaixo, formatarPlaca, descricaoVeiculo } from '@/types/domain'
import { useClientes, useVeiculos } from '@/features/clientes/hooks'
import { useProdutos } from '@/features/produtos/hooks'
import { useServicos } from '@/features/servicos/hooks'
import { useOrcamentos, useOrdensServico } from '@/features/atendimento/hooks'

/**
 * Painel: atendimento do dia (OS na oficina, prontas, orçamentos em aberto,
 * entregue no mês), cadastros e alertas de estoque. Indicadores financeiros
 * completos chegam com o módulo Financeiro.
 */
export function DashboardPage() {
  const { data: profile } = useProfile()
  const { podeVerCustos } = usePermissoes()
  const clientes = useClientes()
  const veiculos = useVeiculos()
  const produtos = useProdutos()
  const servicos = useServicos()
  const ordens = useOrdensServico()
  const orcamentos = useOrcamentos()

  const carregando = clientes.isLoading || veiculos.isLoading || produtos.isLoading || servicos.isLoading
  const nome = profile?.nome?.split(' ')[0]

  const dados = React.useMemo(() => {
    const listaProdutos = (produtos.data ?? []).filter((p) => p.ativo)
    const baixos = listaProdutos
      .filter(estoqueBaixo)
      .sort((a, b) => a.estoque_atual - a.estoque_minimo - (b.estoque_atual - b.estoque_minimo))
    const valorEstoque = listaProdutos
      .filter((p) => p.controla_estoque && p.estoque_atual > 0)
      .reduce((soma, p) => soma + p.estoque_atual * p.preco_custo, 0)
    const nomesClientes = new Map((clientes.data ?? []).map((c) => [c.id, c.nome]))
    const ultimosVeiculos = [...(veiculos.data ?? [])]
      .filter((v) => v.ativo)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 5)
      .map((v) => ({ ...v, nomeCliente: nomesClientes.get(v.cliente_id) ?? '—' }))
    const hoje = new Date()
    const doMes = (iso: string | null) => {
      if (!iso) return false
      const d = new Date(iso)
      return d.getFullYear() === hoje.getFullYear() && d.getMonth() === hoje.getMonth()
    }
    const listaOs = ordens.data ?? []
    const naOficina = listaOs.filter((o) => !STATUS_OS_ENCERRADOS.includes(o.status))
    const orcAbertos = (orcamentos.data ?? []).filter((o) => o.status === 'aberto')
    const entreguesMes = listaOs.filter((o) => o.status === 'entregue' && doMes(o.data_entrega))
    return {
      naOficina: naOficina.length,
      prontas: naOficina.filter((o) => o.status === 'pronta').length,
      orcAbertos: orcAbertos.length,
      valorOrcAbertos: orcAbertos.reduce((s, o) => s + o.total, 0),
      entreguesMes: entreguesMes.length,
      faturadoMes: entreguesMes.reduce((s, o) => s + o.total, 0),
      clientes: (clientes.data ?? []).filter((c) => c.ativo).length,
      veiculos: (veiculos.data ?? []).filter((v) => v.ativo).length,
      produtos: listaProdutos.length,
      servicos: (servicos.data ?? []).filter((s) => s.ativo).length,
      baixos,
      valorEstoque,
      ultimosVeiculos,
    }
  }, [clientes.data, veiculos.data, produtos.data, servicos.data, ordens.data, orcamentos.data])

  if (carregando) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="animate-spin text-brand-600" size={28} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="auth-brand-panel relative overflow-hidden rounded-3xl px-6 py-7 text-white md:px-8">
        <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.11em] text-brand-200 uppercase">
              <span className="size-1.5 rounded-full bg-accent-400" />
              Visão geral
            </p>
            <h1 className="text-3xl font-bold tracking-[-0.04em]">Olá{nome ? `, ${nome}` : ''}.</h1>
            <p className="mt-2 text-sm text-brand-100">A oficina organizada, do primeiro contato à entrega do carro.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Indicador icone={ClipboardList} rotulo="Na oficina" valor={dados.naOficina} detalhe={dados.prontas ? `${dados.prontas} pronta(s) p/ retirada` : undefined} to="/ordens-servico" destaque />
        <Indicador icone={FileText} rotulo="Orçamentos em aberto" valor={dados.orcAbertos} detalhe={podeVerCustos ? formatarMoeda(dados.valorOrcAbertos) : undefined} to="/orcamentos" destaque />
        <Indicador icone={CheckCircle2} rotulo="Entregues no mês" valor={dados.entreguesMes} to="/ordens-servico" destaque />
        {podeVerCustos ? (
          <Indicador icone={Wallet} rotulo="Faturado no mês" valor={formatarMoeda(dados.faturadoMes)} detalhe="OS entregues" to="/ordens-servico" destaque />
        ) : (
          <Indicador icone={Wrench} rotulo="Prontas p/ retirada" valor={dados.prontas} to="/ordens-servico" destaque />
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Indicador icone={Users} rotulo="Clientes ativos" valor={dados.clientes} to="/clientes" />
        <Indicador icone={Car} rotulo="Veículos" valor={dados.veiculos} to="/veiculos" />
        <Indicador icone={Package} rotulo="Produtos e peças" valor={dados.produtos} to="/produtos" />
        <Indicador icone={Wrench} rotulo="Serviços" valor={dados.servicos} to="/servicos" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-4 py-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">Estoque abaixo do mínimo</p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">{dados.baixos.length}</p>
              </div>
              <div
                className={
                  dados.baixos.length > 0
                    ? 'flex size-10 items-center justify-center rounded-xl bg-warning-100 text-warning-700'
                    : 'flex size-10 items-center justify-center rounded-xl bg-success-100 text-success-700'
                }
              >
                {dados.baixos.length > 0 ? <AlertTriangle size={19} /> : <Boxes size={19} />}
              </div>
            </div>
            {dados.baixos.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhuma peça abaixo do mínimo.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {dados.baixos.slice(0, 6).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="truncate text-slate-700">{p.descricao}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      <strong className="text-danger-500">{formatarQuantidade(p.estoque_atual)}</strong> / mín.{' '}
                      {formatarQuantidade(p.estoque_minimo)} {p.unidade}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
              {podeVerCustos ? (
                <span className="text-slate-500">
                  Valor em estoque (custo): <strong className="text-slate-700">{formatarMoeda(dados.valorEstoque)}</strong>
                </span>
              ) : (
                <span />
              )}
              <Link to="/produtos?filtro=estoque-baixo" className="font-medium text-brand-600 hover:text-brand-700">
                Ver peças →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-4 py-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">Últimos veículos cadastrados</p>
              <Car size={18} className="text-slate-400" />
            </div>
            {dados.ultimosVeiculos.length === 0 ? (
              <p className="text-sm text-slate-400">Nenhum veículo cadastrado ainda.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {dados.ultimosVeiculos.map((v) => (
                  <li key={v.id}>
                    <Link
                      to={`/clientes/${v.cliente_id}`}
                      className="flex items-center justify-between gap-3 py-2 text-sm hover:text-brand-700"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-slate-700">{descricaoVeiculo(v)}</span>
                        <span className="block truncate text-xs text-slate-400">{v.nomeCliente}</span>
                      </span>
                      <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600">
                        {formatarPlaca(v.placa)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Atalho icone={FileText} titulo="Orçamentos" descricao="Monte, envie e aprove pelo WhatsApp" to="/orcamentos" />
        <Atalho icone={Truck} titulo="Fornecedores" descricao="Quem fornece as peças da oficina" to="/fornecedores" />
        <Atalho icone={ClipboardList} titulo="Quadro da oficina" descricao="Cada OS na etapa em que está" to="/ordens-servico" />
      </div>
    </div>
  )
}

function Indicador({
  icone: Icone,
  rotulo,
  valor,
  detalhe,
  to,
  destaque,
}: {
  icone: LucideIcon
  rotulo: string
  valor: number | string
  detalhe?: string
  to: string
  destaque?: boolean
}) {
  return (
    <Link to={to}>
      <Card className="h-full transition-colors hover:border-brand-300">
        <CardContent className="flex items-center justify-between gap-3 py-5">
          <div>
            <p className="text-sm font-medium text-slate-500">{rotulo}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{typeof valor === 'number' ? valor.toLocaleString('pt-BR') : valor}</p>
            {detalhe && <p className="mt-0.5 text-xs text-slate-400">{detalhe}</p>}
          </div>
          <div className={destaque ? 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600' : 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700'}>
            <Icone size={19} />
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function Atalho({
  icone: Icone,
  titulo,
  descricao,
  to,
}: {
  icone: LucideIcon
  titulo: string
  descricao: string
  to: string
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50/40"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
        <Icone size={19} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800">{titulo}</p>
        <p className="truncate text-xs text-slate-500">{descricao}</p>
      </div>
      <ChevronRight size={16} className="text-slate-300" />
    </Link>
  )
}
