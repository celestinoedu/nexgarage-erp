import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useOficinas } from '@/hooks/useOficinas'
import { abrirOficina, oficinaSelecionada, selecaoOficinaInvalida } from '@/lib/oficinaAtiva'

export function OficinaGate({ children }: { children: React.ReactNode }) {
  const { data: oficinas, isLoading, isError, refetch } = useOficinas()
  const principal = oficinas?.find((oficina) => oficina.principal)
  const selecionada = oficinas?.some((oficina) => oficina.id === oficinaSelecionada)
  const deveCorrigir = oficinas !== undefined && (
    selecaoOficinaInvalida || (oficinaSelecionada ? !selecionada : !principal && oficinas.length > 0)
  )
  const destino = principal ? null : oficinas?.[0]?.id ?? null

  useEffect(() => {
    if (deveCorrigir && !isError) abrirOficina(destino, true)
  }, [deveCorrigir, destino, isError])

  if (isError) {
    return (
      <main className="app-min-screen grid place-items-center bg-mist p-6 text-center">
        <div>
          <p role="alert" className="mb-4 text-sm text-slate-700">Não foi possível carregar suas oficinas.</p>
          <Button variant="secondary" onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      </main>
    )
  }
  if (isLoading || deveCorrigir) {
    return (
      <main className="app-min-screen flex flex-col items-center justify-center gap-3 bg-mist" role="status">
        <Loader2 className="animate-spin text-brand-600" size={24} aria-hidden="true" />
        <p className="text-sm text-slate-500">Preparando sua oficina…</p>
      </main>
    )
  }
  return children
}
