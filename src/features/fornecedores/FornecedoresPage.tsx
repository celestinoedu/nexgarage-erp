import * as React from 'react'
import { MessageCircle, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  BotaoIcone,
  CabecalhoPagina,
  CampoBusca,
  Carregando,
  CLASSE_LINHA,
  ErroCarregar,
  EstadoVazio,
  FiltroInativos,
  TabelaCard,
} from '@/components/shared/Pagina'
import { ConfirmarExclusaoDialog } from '@/components/shared/ConfirmarExclusaoDialog'
import { correspondeBusca, formatarDocumento, formatarTelefone, linkWhatsapp } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import type { Fornecedor } from '@/types/domain'
import { useFornecedorMutacoes, useFornecedores } from './hooks'
import { FornecedorFormDialog } from './components/FornecedorFormDialog'

export function FornecedoresPage() {
  const { data: fornecedores, isLoading, isError, refetch } = useFornecedores()
  const { excluir } = useFornecedorMutacoes()
  const { podeCadastrar, podeExcluir } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Fornecedor | null>(null)
  const [excluindo, setExcluindo] = React.useState<Fornecedor | null>(null)

  const filtrados = React.useMemo(
    () =>
      (fornecedores ?? []).filter((f) => {
        if (!mostrarInativos && !f.ativo) return false
        return correspondeBusca(busca, [f.nome, f.nome_fantasia, f.documento, f.categoria, f.contato_nome, f.telefone, f.whatsapp])
      }),
    [fornecedores, busca, mostrarInativos],
  )

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Fornecedores"
        descricao="De quem a oficina compra peças e serviços."
        acoes={
          podeCadastrar && (
            <Button
              variant="accent"
              onClick={() => {
                setSelecionado(null)
                setFormAberto(true)
              }}
            >
              <Plus />
              Novo fornecedor
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por nome, CNPJ, categoria…" />
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={Truck}
          titulo={fornecedores?.length ? 'Nenhum fornecedor com essa busca' : 'Nenhum fornecedor cadastrado ainda'}
          descricao={fornecedores?.length ? undefined : 'Cadastre suas autopeças e distribuidores para registrar compras e contas a pagar.'}
        />
      ) : (
        <TabelaCard
          colunas={[
            { titulo: 'Fornecedor' },
            { titulo: 'CPF/CNPJ' },
            { titulo: 'Categoria' },
            { titulo: 'Contato' },
            { titulo: 'Situação' },
            { titulo: 'Ações', className: 'text-right' },
          ]}
        >
          {filtrados.map((f) => {
            const zap = linkWhatsapp(f.whatsapp ?? f.telefone)
            return (
              <tr key={f.id} className={CLASSE_LINHA}>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{f.nome_fantasia || f.nome}</p>
                  {f.nome_fantasia && <p className="text-xs text-slate-400">{f.nome}</p>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatarDocumento(f.documento)}</td>
                <td className="px-4 py-3 text-slate-500">{f.categoria ?? '—'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  <span className="flex items-center gap-2">
                    {[f.contato_nome, formatarTelefone(f.whatsapp ?? f.telefone)].filter(Boolean).join(' · ') || '—'}
                    {zap && (
                      <a href={zap} target="_blank" rel="noreferrer" className="rounded-md p-1 text-success-500 hover:bg-success-100" aria-label="Abrir WhatsApp" title="Abrir WhatsApp">
                        <MessageCircle size={15} />
                      </a>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={f.ativo ? 'success' : 'neutral'}>{f.ativo ? 'Ativo' : 'Inativo'}</Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {podeCadastrar && (
                      <BotaoIcone
                        icone={Pencil}
                        rotulo="Editar fornecedor"
                        onClick={() => {
                          setSelecionado(f)
                          setFormAberto(true)
                        }}
                      />
                    )}
                    {podeExcluir && <BotaoIcone icone={Trash2} rotulo="Excluir fornecedor" tom="perigo" onClick={() => setExcluindo(f)} />}
                  </div>
                </td>
              </tr>
            )
          })}
        </TabelaCard>
      )}

      <FornecedorFormDialog open={formAberto} onOpenChange={setFormAberto} fornecedor={selecionado} />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(a) => !a && setExcluindo(null)}
        titulo="Excluir fornecedor?"
        alvo={excluindo?.nome ?? ''}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Fornecedor excluído."
      />
    </div>
  )
}
