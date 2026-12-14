import { Document, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { baixarBlob } from '@/lib/download'
import { formatarDocumento, formatarMoeda, formatarQuantidade, formatarTelefone } from '@/lib/formatos'
import type { EmpresaConfig } from '@/hooks/useEmpresaConfig'
import {
  STATUS_OS_LABEL,
  descricaoVeiculo,
  formatarPlaca,
  numeroDocumento,
  rotuloCombustivel,
  type Configuracoes,
  type Item,
  type OrcamentoComRelacoes,
  type OrdemServicoComRelacoes,
} from '@/types/domain'

// PDF não usa Tailwind: cores da marca repetidas aqui (docs/design-system.md).
const COR = { marca: '#1f4f69', acento: '#f26a1b', texto: '#1e293b', suave: '#64748b', borda: '#e2e8f0', fundo: '#f4f6f8' }

const s = StyleSheet.create({
  page: { padding: 32, paddingBottom: 56, fontSize: 9, color: COR.texto, fontFamily: 'Helvetica' },
  topo: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: COR.marca, paddingBottom: 10, marginBottom: 12 },
  empresa: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '62%' },
  logo: { width: 44, height: 44, objectFit: 'contain' },
  empresaNome: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: COR.marca },
  linhaSuave: { fontSize: 8, color: COR.suave },
  titulo: { fontSize: 13, fontFamily: 'Helvetica-Bold', textAlign: 'right' },
  tituloNumero: { fontSize: 18, fontFamily: 'Helvetica-Bold', color: COR.acento, textAlign: 'right' },
  direita: { textAlign: 'right' },
  caixa: { borderWidth: 1, borderColor: COR.borda, borderRadius: 4, padding: 8, marginBottom: 10 },
  grade: { flexDirection: 'row', flexWrap: 'wrap' },
  campo: { width: '33.33%', marginBottom: 5, paddingRight: 6 },
  campoMeio: { width: '50%', marginBottom: 5, paddingRight: 6 },
  rotulo: { fontSize: 7, color: COR.suave, textTransform: 'uppercase', marginBottom: 1 },
  valor: { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  secao: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: COR.marca, marginBottom: 4, marginTop: 4, textTransform: 'uppercase' },
  tabela: { borderWidth: 1, borderColor: COR.borda, borderRadius: 4, marginBottom: 8 },
  thLinha: { flexDirection: 'row', backgroundColor: COR.fundo, paddingVertical: 4, paddingHorizontal: 6 },
  tdLinha: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: COR.borda },
  th: { fontSize: 7, fontFamily: 'Helvetica-Bold', color: COR.suave, textTransform: 'uppercase' },
  cDesc: { width: '50%' },
  cQtd: { width: '10%', textAlign: 'right' },
  cUnit: { width: '14%', textAlign: 'right' },
  cDescTo: { width: '12%', textAlign: 'right' },
  cTotal: { width: '14%', textAlign: 'right' },
  totais: { alignSelf: 'flex-end', width: '45%', marginTop: 2 },
  totalLinha: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  totalFinal: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: COR.marca, marginTop: 3, paddingTop: 4 },
  totalFinalValor: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: COR.marca },
  texto: { fontSize: 8.5, lineHeight: 1.4, color: '#334155' },
  checkLinha: { width: '50%', flexDirection: 'row', marginBottom: 2, paddingRight: 6 },
  assinaturas: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 34 },
  assinatura: { width: '44%', borderTopWidth: 1, borderTopColor: COR.suave, paddingTop: 3, textAlign: 'center', fontSize: 8, color: COR.suave },
  rodape: { position: 'absolute', bottom: 22, left: 32, right: 32, fontSize: 7, color: '#94a3b8', textAlign: 'center' },
})

function data(valor: string | null | undefined, comHora = false) {
  if (!valor) return '—'
  return format(parseISO(valor), comHora ? "dd/MM/yyyy 'às' HH:mm" : 'dd/MM/yyyy', { locale: ptBR })
}

interface DadosPdf {
  tipo: 'orcamento' | 'os'
  empresa: EmpresaConfig | null | undefined
  config: Configuracoes | null | undefined
  itens: Item[]
}

type PropsPdf = DadosPdf & ({ tipo: 'orcamento'; doc: OrcamentoComRelacoes } | { tipo: 'os'; doc: OrdemServicoComRelacoes })

function DocumentoPdf(props: PropsPdf) {
  const { empresa, config, doc } = props
  const ehOs = props.tipo === 'os'
  const os = ehOs ? (props.doc as OrdemServicoComRelacoes) : null
  const orc = !ehOs ? (props.doc as OrcamentoComRelacoes) : null
  // No orçamento saem os itens não recusados; na OS, só os aprovados.
  const itens = props.itens.filter((i) => (ehOs ? i.aprovado === true : i.aprovado !== false))
  const servicos = itens.filter((i) => i.tipo === 'servico')
  const pecas = itens.filter((i) => i.tipo === 'produto')
  const km = os ? os.km_entrada : orc?.km ?? null
  const textoFinal = ehOs ? config?.texto_os : config?.texto_orcamento

  return (
    <Document title={`${ehOs ? 'OS' : 'Orçamento'} ${numeroDocumento(doc.numero)}`}>
      <Page size="A4" style={s.page}>
        <View style={s.topo}>
          <View style={s.empresa}>
            {empresa?.mostrar_logo && empresa.logo_url && <Image style={s.logo} src={empresa.logo_url} />}
            <View>
              <Text style={s.empresaNome}>{empresa?.nome_fantasia ?? 'Oficina'}</Text>
              {empresa?.documento && <Text style={s.linhaSuave}>CNPJ/CPF {formatarDocumento(empresa.documento)}</Text>}
              {empresa?.mostrar_telefone && empresa.telefone && <Text style={s.linhaSuave}>{formatarTelefone(empresa.telefone)}</Text>}
              {empresa?.mostrar_email && empresa.email && <Text style={s.linhaSuave}>{empresa.email}</Text>}
              {empresa?.mostrar_endereco && empresa.endereco && <Text style={s.linhaSuave}>{empresa.endereco}</Text>}
            </View>
          </View>
          <View>
            <Text style={s.titulo}>{ehOs ? 'Ordem de Serviço' : 'Orçamento'}</Text>
            <Text style={s.tituloNumero}>Nº {numeroDocumento(doc.numero)}</Text>
            {os && <Text style={[s.linhaSuave, s.direita]}>Situação: {STATUS_OS_LABEL[os.status]}</Text>}
            {orc && <Text style={[s.linhaSuave, s.direita]}>Emitido em {data(orc.created_at)}</Text>}
            {orc?.validade && <Text style={[s.linhaSuave, s.direita]}>Válido até {data(orc.validade)}</Text>}
          </View>
        </View>

        <View style={s.caixa}>
          <View style={s.grade}>
            <View style={s.campo}>
              <Text style={s.rotulo}>Cliente</Text>
              <Text style={s.valor}>{doc.cliente?.nome ?? '—'}</Text>
            </View>
            <View style={s.campo}>
              <Text style={s.rotulo}>CPF/CNPJ</Text>
              <Text style={s.valor}>{formatarDocumento(doc.cliente?.documento)}</Text>
            </View>
            <View style={s.campo}>
              <Text style={s.rotulo}>Telefone</Text>
              <Text style={s.valor}>{formatarTelefone(doc.cliente?.whatsapp || doc.cliente?.telefone) || '—'}</Text>
            </View>
            <View style={s.campo}>
              <Text style={s.rotulo}>Veículo</Text>
              <Text style={s.valor}>{doc.veiculo ? descricaoVeiculo(doc.veiculo) : '—'}</Text>
            </View>
            <View style={s.campo}>
              <Text style={s.rotulo}>Placa</Text>
              <Text style={s.valor}>{doc.veiculo ? formatarPlaca(doc.veiculo.placa) : '—'}</Text>
            </View>
            <View style={s.campo}>
              <Text style={s.rotulo}>Km</Text>
              <Text style={s.valor}>{km !== null ? km.toLocaleString('pt-BR') : '—'}</Text>
            </View>
            {os && (
              <>
                <View style={s.campo}>
                  <Text style={s.rotulo}>Entrada</Text>
                  <Text style={s.valor}>{data(os.data_entrada, true)}</Text>
                </View>
                <View style={s.campo}>
                  <Text style={s.rotulo}>Previsão de entrega</Text>
                  <Text style={s.valor}>{data(os.previsao_entrega, true)}</Text>
                </View>
                <View style={s.campo}>
                  <Text style={s.rotulo}>{os.data_entrega ? 'Entregue em' : 'Combustível'}</Text>
                  <Text style={s.valor}>{os.data_entrega ? data(os.data_entrega, true) : rotuloCombustivel(os.nivel_combustivel)}</Text>
                </View>
              </>
            )}
          </View>
          {doc.relato_cliente && (
            <View style={{ marginTop: 3 }}>
              <Text style={s.rotulo}>Relato do cliente</Text>
              <Text style={s.texto}>{doc.relato_cliente}</Text>
            </View>
          )}
          {os?.diagnostico && (
            <View style={{ marginTop: 4 }}>
              <Text style={s.rotulo}>Diagnóstico</Text>
              <Text style={s.texto}>{os.diagnostico}</Text>
            </View>
          )}
        </View>

        <TabelaItens titulo="Serviços" itens={servicos} />
        <TabelaItens titulo="Peças e produtos" itens={pecas} />

        <View style={s.totais}>
          <View style={s.totalLinha}>
            <Text>Serviços</Text>
            <Text>{formatarMoeda(doc.total_servicos)}</Text>
          </View>
          <View style={s.totalLinha}>
            <Text>Peças e produtos</Text>
            <Text>{formatarMoeda(doc.total_produtos)}</Text>
          </View>
          {doc.desconto > 0 && (
            <View style={s.totalLinha}>
              <Text>Desconto</Text>
              <Text>- {formatarMoeda(doc.desconto)}</Text>
            </View>
          )}
          <View style={s.totalFinal}>
            <Text style={{ fontFamily: 'Helvetica-Bold' }}>Total</Text>
            <Text style={s.totalFinalValor}>{formatarMoeda(doc.total)}</Text>
          </View>
        </View>

        {os && os.checklist.length > 0 && (
          <View wrap={false}>
            <Text style={s.secao}>Checklist de entrada</Text>
            <View style={[s.caixa, s.grade]}>
              {os.checklist.map((c, i) => (
                <View key={i} style={s.checkLinha}>
                  <Text style={{ width: 14, fontFamily: 'Helvetica-Bold', color: c.ok === false ? '#b91c1c' : COR.marca }}>
                    {c.ok === true ? 'OK' : c.ok === false ? '!' : '–'}
                  </Text>
                  <Text style={s.texto}>
                    {c.item}
                    {c.obs ? ` (${c.obs})` : ''}
                  </Text>
                </View>
              ))}
            </View>
            {os.avarias && (
              <View style={s.caixa}>
                <Text style={s.rotulo}>Avarias e observações da entrada</Text>
                <Text style={s.texto}>{os.avarias}</Text>
              </View>
            )}
          </View>
        )}

        {doc.observacoes && (
          <View style={s.caixa} wrap={false}>
            <Text style={s.rotulo}>Observações</Text>
            <Text style={s.texto}>{doc.observacoes}</Text>
          </View>
        )}

        {textoFinal && (
          <View style={{ marginTop: 4 }} wrap={false}>
            <Text style={s.texto}>{textoFinal}</Text>
          </View>
        )}

        {os && config?.termo_garantia && (
          <View style={{ marginTop: 6 }} wrap={false}>
            <Text style={s.secao}>Garantia</Text>
            <Text style={s.texto}>{config.termo_garantia}</Text>
          </View>
        )}

        <View style={s.assinaturas} wrap={false}>
          <Text style={s.assinatura}>{empresa?.nome_fantasia ?? 'Oficina'}</Text>
          <Text style={s.assinatura}>{doc.cliente?.nome ?? 'Cliente'}</Text>
        </View>

        <Text
          style={s.rodape}
          fixed
          render={({ pageNumber, totalPages }) =>
            `Gerado pelo NexGarage em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm")} · sem valor fiscal · página ${pageNumber} de ${totalPages}`
          }
        />
      </Page>
    </Document>
  )
}

function TabelaItens({ titulo, itens }: { titulo: string; itens: Item[] }) {
  if (itens.length === 0) return null
  return (
    <View>
      <Text style={s.secao}>{titulo}</Text>
      <View style={s.tabela}>
        <View style={s.thLinha}>
          <Text style={[s.th, s.cDesc]}>Descrição</Text>
          <Text style={[s.th, s.cQtd]}>Qtd</Text>
          <Text style={[s.th, s.cUnit]}>Valor un.</Text>
          <Text style={[s.th, s.cDescTo]}>Desconto</Text>
          <Text style={[s.th, s.cTotal]}>Total</Text>
        </View>
        {itens.map((i) => (
          <View key={i.id} style={s.tdLinha} wrap={false}>
            <View style={s.cDesc}>
              <Text>{i.descricao}</Text>
              {i.garantia_dias ? <Text style={s.linhaSuave}>Garantia: {i.garantia_dias} dias</Text> : null}
            </View>
            <Text style={s.cQtd}>{formatarQuantidade(i.quantidade)}</Text>
            <Text style={s.cUnit}>{formatarMoeda(i.valor_unitario)}</Text>
            <Text style={s.cDescTo}>{i.desconto > 0 ? formatarMoeda(i.desconto) : '—'}</Text>
            <Text style={s.cTotal}>{formatarMoeda(i.total)}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Gera o PDF em memória e baixa (orcamento-0042.pdf / os-0042.pdf). */
export async function baixarPdfDocumento(props: PropsPdf) {
  const blob = await pdf(<DocumentoPdf {...props} />).toBlob()
  const prefixo = props.tipo === 'os' ? 'os' : 'orcamento'
  baixarBlob(blob, `${prefixo}-${numeroDocumento(props.doc.numero)}.pdf`)
}
