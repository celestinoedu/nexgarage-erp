import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Car } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { buscarFotoModelo, chaveFotoModelo, FOTOS_LOCAIS, paginaFoto, type FotoModelo } from '../fotosModelo'

function CreditosFoto({ foto }: { foto: FotoModelo }) {
  return (
    <p className="text-xs text-slate-500">
      <a className="text-brand-700 underline" href={paginaFoto(foto.arquivo)} target="_blank" rel="noreferrer" title={foto.arquivo}>
        {foto.autor || 'Wikimedia Commons'}
      </a>
      {' · '}
      <a className="text-brand-700 underline" href={foto.urlLicenca} target="_blank" rel="noreferrer">{foto.licenca}</a>
    </p>
  )
}

interface FotoModeloVeiculoProps {
  marca: string | null | undefined
  modelo: string | null | undefined
  miniatura?: boolean
}

export function FotoModeloVeiculo({ marca, modelo, miniatura = false }: FotoModeloVeiculoProps) {
  const chave = chaveFotoModelo(marca, modelo)
  const fotoLocal = FOTOS_LOCAIS.get(chave)
  const [chaveEstavel, setChaveEstavel] = useState('')
  const [urlComErro, setUrlComErro] = useState<string>()

  useEffect(() => {
    if (miniatura || !chave || fotoLocal) return
    const timer = window.setTimeout(() => setChaveEstavel(chave), 650)
    return () => window.clearTimeout(timer)
  }, [chave, fotoLocal, miniatura])

  const consultar = Boolean(chave && !fotoLocal && (miniatura || chaveEstavel === chave))
  const consulta = useQuery({
    queryKey: ['foto-modelo-veiculo', chave],
    queryFn: ({ signal }) => buscarFotoModelo(chave, signal),
    enabled: consultar,
    staleTime: 24 * 60 * 60_000,
    gcTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const candidata = fotoLocal ?? consulta.data
  const foto = candidata && candidata.url !== urlComErro ? candidata : undefined
  const quadro = cn(
    'flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-slate-400',
    miniatura ? 'h-12 w-16' : 'h-20 w-28',
  )
  const descricao = `Foto ilustrativa de ${[marca, modelo].filter(Boolean).join(' ')}`
  const imagem = foto ? (
    <img
      className="size-full object-contain"
      src={foto.url}
      alt={descricao}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setUrlComErro(foto.url)}
    />
  ) : <Car aria-hidden="true" size={miniatura ? 20 : 26} />

  if (miniatura) {
    if (!foto) return <div className={quadro} title="Sem foto de referência">{imagem}</div>
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className={cn(quadro, 'focus-visible:ring-2 focus-visible:ring-brand-500')} title="Ver créditos da foto ilustrativa" aria-label={descricao + ' — ver créditos'}>
            {imagem}
          </button>
        </PopoverTrigger>
        <PopoverContent aria-label="Créditos da foto ilustrativa" className="max-w-64 px-3 py-2">
          <p className="mb-1 text-xs font-semibold text-slate-700">Foto ilustrativa</p>
          <CreditosFoto foto={foto} />
        </PopoverContent>
      </Popover>
    )
  }

  const informacao = foto ? 'Foto ilustrativa do modelo'
    : !chave ? 'Informe a marca e o modelo para buscar uma foto.'
    : !fotoLocal && (chaveEstavel !== chave || consulta.isFetching) ? 'Buscando foto do modelo…'
    : 'Foto de referência indisponível para este modelo.'

  return (
    <figure className="flex items-center gap-3" aria-live="polite">
      <div className={quadro}>{imagem}</div>
      <figcaption className="space-y-1">
        <p className="text-sm text-slate-600">{informacao}</p>
        {foto && <CreditosFoto foto={foto} />}
      </figcaption>
    </figure>
  )
}
