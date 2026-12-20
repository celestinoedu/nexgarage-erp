import { useState, type FormEvent } from 'react'
import { ArrowLeft, Building2, Check, Loader2, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { useOficinas } from '@/hooks/useOficinas'
import { usePermissoes } from '@/hooks/usePermissoes'
import { abrirOficina } from '@/lib/oficinaAtiva'
import { supabase } from '@/lib/supabase'
import { ROLE_USUARIO_LABEL } from '@/types/domain'

export function OficinasPage() {
  const { data: oficinas } = useOficinas()
  const { data: empresa } = useEmpresaConfig()
  const { isAdmin } = usePermissoes()
  const [aberto, setAberto] = useState(false)
  const [id, setId] = useState('')
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  function iniciar() {
    setId(crypto.randomUUID())
    setNome('')
    setErro('')
    setAberto(true)
  }

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    setOcupado(true)
    setErro('')
    try {
      const { data, error } = await supabase.rpc('criar_filial', { p_id: id, p_nome: nome.trim() })
      if (error || data !== id) {
        setErro(error?.code === '23505'
          ? 'Já existe uma oficina com esse nome nesta rede.'
          : 'Não foi possível cadastrar a oficina. Confira os dados e tente novamente.')
        return
      }
      abrirOficina(id)
    } catch {
      setErro('Não foi possível conectar. Tente novamente.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/configuracoes" className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft size={15} /> Configurações
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Oficinas</h1>
          <p className="text-sm text-slate-500">Escolha a unidade em que você quer trabalhar.</p>
        </div>
        {isAdmin && empresa && !empresa.is_demo && (
          <Button type="button" onClick={iniciar}><Plus size={18} /> Cadastrar filial</Button>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {oficinas?.map((oficina) => (
          <li key={oficina.id}>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Building2 size={20} className="shrink-0 text-brand-700" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-slate-800">{oficina.nome_fantasia || 'Oficina'}</p>
                  <p className="text-xs text-slate-500">{ROLE_USUARIO_LABEL[oficina.papel]}</p>
                </div>
                {oficina.id === empresa?.id ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700">
                    <Check size={15} aria-hidden="true" /> Oficina ativa
                  </span>
                ) : (
                  <Button type="button" variant="secondary" size="sm" onClick={() => abrirOficina(oficina.id)}>
                    Abrir
                  </Button>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      <Dialog open={aberto} onOpenChange={(open) => { if (!ocupado) setAberto(open) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cadastrar filial</DialogTitle>
            <DialogDescription>A filial terá equipe, estoque e ordens de serviço próprios.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(evento) => void criar(evento)}>
            <Label htmlFor="nome-filial">Nome da filial</Label>
            <Input id="nome-filial" className="mt-1.5" value={nome} maxLength={100} autoFocus
              onChange={(evento) => setNome(evento.target.value)} />
            {erro && <p role="alert" className="mt-2 text-sm text-danger-600">{erro}</p>}
            <DialogFooter>
              <Button variant="secondary" type="button" disabled={ocupado} onClick={() => setAberto(false)}>Cancelar</Button>
              <Button type="submit" disabled={ocupado || nome.trim().length < 2}>
                {ocupado && <Loader2 className="animate-spin" />} Cadastrar filial
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
