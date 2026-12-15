import foto1 from '@/assets/fotos-veiculos/chevrolet-onix.jpg'
import foto2 from '@/assets/fotos-veiculos/renault-sandero.png'
import foto3 from '@/assets/fotos-veiculos/toyota-corolla.jpg'
import foto4 from '@/assets/fotos-veiculos/volkswagen-polo.jpg'
import foto5 from '@/assets/fotos-veiculos/fiat-fiorino.jpg'
import foto6 from '@/assets/fotos-veiculos/fiat-strada.jpg'
import foto7 from '@/assets/fotos-veiculos/hyundai-hb20.png'
import { APP_VERSION } from '@/lib/appInfo'

export interface FotoModelo {
  url: string
  arquivo: string
  autor: string
  licenca: string
  urlLicenca: string
}

// Miniaturas verificadas do Wikimedia Commons para modelos comuns no Brasil.
export const FOTOS_LOCAIS = new Map<string, FotoModelo>([
  ['chevrolet onix', { url: foto1, arquivo: 'Chevrolet Onix II front Brazil.jpg', autor: 'Heduardo55', licenca: 'CC0', urlLicenca: 'https://creativecommons.org/publicdomain/zero/1.0/' }],
  ['renault sandero', { url: foto2, arquivo: 'Renault Sandero 2020 front view (Colombia).png', autor: 'Autosdeprimera', licenca: 'CC BY 3.0', urlLicenca: 'https://creativecommons.org/licenses/by/3.0/' }],
  ['toyota corolla', { url: foto3, arquivo: 'Toyota Corolla Limousine Hybrid Genf 2019 1Y7A5576.jpg', autor: 'Alexander Migl', licenca: 'CC BY-SA 4.0', urlLicenca: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['volkswagen polo', { url: foto4, arquivo: 'Volkswagen Polo VI GTI (2021) 1X7A0344.jpg', autor: 'Alexander Migl', licenca: 'CC BY-SA 4.0', urlLicenca: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['fiat fiorino', { url: foto5, arquivo: 'Fiat Fiorino XMF 2650 in Punta del Este 2015.JPG', autor: 'NaBUru38', licenca: 'CC BY-SA 4.0', urlLicenca: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['fiat strada', { url: foto6, arquivo: 'Fiat Strada 2020 Volcano in Montevideo (front).jpg', autor: 'NaBUru38', licenca: 'CC BY-SA 4.0', urlLicenca: 'https://creativecommons.org/licenses/by-sa/4.0/' }],
  ['hyundai hb20', { url: foto7, arquivo: '2023 Hyundai HB20 1.0 T-GDi Platinum Plus (Brazil) front view.png', autor: 'Autosdeprimera', licenca: 'CC BY 3.0', urlLicenca: 'https://creativecommons.org/licenses/by/3.0/' }],
])

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function chaveFotoModelo(marca: string | null | undefined, modelo: string | null | undefined) {
  const fabricante = normalizar(marca ?? '')
  const modeloNormalizado = normalizar(modelo ?? '')
  if (!fabricante || !modeloNormalizado || modeloNormalizado === fabricante) return ''
  return (modeloNormalizado.startsWith(fabricante + ' ') ? modeloNormalizado : fabricante + ' ' + modeloNormalizado).slice(0, 90)
}

export function paginaFoto(arquivo: string) {
  return 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(arquivo.replaceAll(' ', '_'))
}

interface ResultadoCommons {
  title: string
  index?: number
  imageinfo?: {
    mime: string
    thumburl?: string
    extmetadata?: Record<string, { value: string }>
  }[]
}

function textoMetadata(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  return (template.content.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function fotoDoResultado(pagina: ResultadoCommons): FotoModelo | null {
  const imagem = pagina.imageinfo?.[0]
  const meta = imagem?.extmetadata
  if (!imagem?.thumburl || !['image/jpeg', 'image/png', 'image/webp'].includes(imagem.mime) || meta?.Restrictions?.value) return null

  const url = new URL(imagem.thumburl)
  if (url.protocol !== 'https:' || !['thumb.wikimedia.org', 'upload.wikimedia.org'].includes(url.hostname)) return null
  url.search = ''

  const licenca = meta?.LicenseShortName?.value ?? ''
  const urlLicenca = meta?.LicenseUrl?.value?.replace(/^http:/, 'https:') ?? ''
  if (!/^(?:CC0|CC BY(?:-SA)? \d\.\d)$/.test(licenca)
    || !/^https:\/\/creativecommons\.org\/(?:licenses\/(?:by|by-sa)\/\d\.\d|publicdomain\/zero\/1\.0)(?:\/[^?#]*)?$/.test(urlLicenca)) return null

  const autor = textoMetadata(meta?.Attribution?.value || meta?.Artist?.value || '')
  if (!autor && licenca !== 'CC0') return null

  return { url: url.href, arquivo: pagina.title.replace(/^File:/, ''), autor, licenca, urlLicenca }
}

export async function buscarFotoModelo(chave: string, signal: AbortSignal): Promise<FotoModelo | null> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '10',
    gsrsearch: `intitle:"${chave}" filetype:bitmap`,
    prop: 'imageinfo',
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: '330',
    iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl|Restrictions',
  })
  const resposta = await fetch('https://commons.wikimedia.org/w/api.php?' + params, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Api-User-Agent': `NexGarage/${APP_VERSION} (https://nexgarage.lotusnegocios.com)` },
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  })
  if (!resposta.ok) throw new Error('O Wikimedia Commons não respondeu à busca de fotos.')
  const resultado: { query?: { pages?: ResultadoCommons[] }; error?: unknown } = await resposta.json()
  if (resultado.error) throw new Error('O Wikimedia Commons não conseguiu buscar a foto.')

  const candidatas = (resultado.query?.pages ?? [])
    .map((pagina) => ({ pagina, titulo: ' ' + normalizar(pagina.title.replace(/^File:/, '')) + ' ' }))
    .filter(({ titulo }) => titulo.includes(' ' + chave + ' ')
      && !/\b(rear|back|interior|backside|traseira|dashboard|engine|motor|logo|emblem|brochure|advertisement|toy|diecast|crash|wreck)\b/.test(titulo))
    .sort((a, b) => Number(/\b(?:front|frente|frontal)\b/.test(b.titulo)) - Number(/\b(?:front|frente|frontal)\b/.test(a.titulo))
      || (a.pagina.index ?? Infinity) - (b.pagina.index ?? Infinity))
  for (const { pagina } of candidatas) {
    const foto = fotoDoResultado(pagina)
    if (foto) return foto
  }
  return null
}
