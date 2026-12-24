<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { AlertTriangle, CircleCheck, Clock, Download, FileText, Inbox, Plus, Scale, UserX, XCircle } from 'lucide-vue-next';
import {
  PRAZO_RESPOSTA_LGPD_DIAS,
  TipoSolicitacaoLgpd,
  type ConsentimentoDto,
  type PaginacaoMeta,
  type PoliticaPrivacidadeDto,
  type PrivacidadePerfilDto,
  type SolicitacaoLgpdDto,
  type StatusSolicitacaoLgpd,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { buscarPolitica, criarSolicitacao, exportarMeusDados, listarConsentimentos, listarMinhasSolicitacoes, registrarConsentimento } from '@/servicos/lgpd';
import { buscarPrivacidade, salvarPrivacidade, solicitarRemocaoPerfil } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarData } from '@/utils/formatacao';

type ChavePrivacidade = keyof PrivacidadePerfilDto;
type TipoSolicitacao = (typeof TipoSolicitacaoLgpd)[keyof typeof TipoSolicitacaoLgpd];

/** RF-PER-14/15/16 + RF-LGP-01/03/04/05: transparência, privacidade, consentimentos e pedidos (CA-08). */
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();
const tl = t.perfil.lgpd;

const politica = ref<PoliticaPrivacidadeDto | null>(null);
const privacidade = ref<PrivacidadePerfilDto | null>(null);
const consentimentos = ref<ConsentimentoDto[]>([]);
const solicitacoes = ref<SolicitacaoLgpdDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref(false);
const carregandoSolicitacoes = ref(false);
const salvandoPrivacidade = ref(false);
const politicaAberta = ref(false);
const novaAberta = ref(false);
const remocaoAberta = ref(false);
const tipoNovo = ref<TipoSolicitacao | null>(null);
const descricaoNova = ref('');
const enviando = ref(false);
const exportando = ref(false);
const erroTipo = ref<string | undefined>();

const podeTitular = computed(() => auth.pode('LGP', 'PROPRIOS'));
const chavesPrivacidade = Object.keys(tl.privacidadeCampos) as ChavePrivacidade[];
const opcoesTipo = Object.values(TipoSolicitacaoLgpd).map((v) => ({ valor: v, rotulo: tl.tipos[v] }));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'protocolo', rotulo: tl.colunas.protocolo },
  { chave: 'tipo', rotulo: tl.colunas.tipo },
  { chave: 'status', rotulo: tl.colunas.status },
  { chave: 'prazo', rotulo: tl.colunas.prazo },
  { chave: 'resposta', rotulo: tl.colunas.resposta },
]);

const STATUS: Record<StatusSolicitacaoLgpd, { tom: 'info' | 'alerta' | 'sucesso' | 'perigo' | 'neutro'; icone: typeof Clock }> = {
  ABERTA: { tom: 'info', icone: Inbox },
  EM_ANALISE: { tom: 'alerta', icone: Clock },
  ATENDIDA: { tom: 'sucesso', icone: CircleCheck },
  NEGADA: { tom: 'perigo', icone: XCircle },
  CANCELADA: { tom: 'neutro', icone: XCircle },
};

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    const [p, priv] = await Promise.all([buscarPolitica(), buscarPrivacidade()]);
    politica.value = p;
    privacidade.value = priv;
    if (podeTitular.value) {
      consentimentos.value = await listarConsentimentos();
      await carregarSolicitacoes(1);
    }
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function carregarSolicitacoes(pagina: number): Promise<void> {
  carregandoSolicitacoes.value = true;
  try {
    const r = await listarMinhasSolicitacoes(pagina);
    solicitacoes.value = r.itens;
    paginacao.value = r.paginacao;
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    carregandoSolicitacoes.value = false;
  }
}

async function salvarPriv(): Promise<void> {
  if (!privacidade.value) return;
  salvandoPrivacidade.value = true;
  try {
    privacidade.value = await salvarPrivacidade(privacidade.value);
    toast.sucesso(tl.privacidadeSalva);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvandoPrivacidade.value = false;
  }
}

async function alternarConsentimento(c: ConsentimentoDto, concedido: boolean): Promise<void> {
  try {
    consentimentos.value = await registrarConsentimento({ base_legal_id: c.base_legal_id, concedido, versao_texto: c.versao_texto });
    toast.sucesso(tl.consentimentoSalvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function abrirNova(): void {
  tipoNovo.value = null;
  descricaoNova.value = '';
  erroTipo.value = undefined;
  novaAberta.value = true;
}

function abrirRemocao(): void {
  descricaoNova.value = '';
  remocaoAberta.value = true;
}

function avisarCriada(s: SolicitacaoLgpdDto): void {
  toast.sucesso(tl.solicitacaoCriada(s.protocolo, formatarData(s.prazo_em)));
  void carregarSolicitacoes(1);
}

async function enviarNova(): Promise<void> {
  if (!tipoNovo.value) {
    erroTipo.value = t.comum.campoObrigatorio;
    return;
  }
  enviando.value = true;
  try {
    const s = await criarSolicitacao({ tipo: tipoNovo.value, descricao: descricaoNova.value.trim() || null });
    novaAberta.value = false;
    avisarCriada(s);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

async function enviarRemocao(): Promise<void> {
  enviando.value = true;
  try {
    const s = await solicitarRemocaoPerfil(descricaoNova.value.trim() || null);
    remocaoAberta.value = false;
    avisarCriada(s);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviando.value = false;
  }
}

async function exportar(): Promise<void> {
  exportando.value = true;
  try {
    const dados = await exportarMeusDados();
    baixarArquivo(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }), 'meus-dados.json');
    toast.sucesso(tl.exportado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    exportando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="6" />
  <EstadoErro v-else-if="erro" @tentar="carregar" />
  <div v-else class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div class="grid min-w-0 content-start gap-5">
      <section v-if="podeTitular" class="superficie p-4 sm:p-5" aria-labelledby="lgpd-solicitacoes">
        <header class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="lgpd-solicitacoes" class="text-base font-semibold text-texto">{{ tl.solicitacoes }}</h2>
            <p class="text-sm text-texto-secundario">{{ tl.prazoDias(PRAZO_RESPOSTA_LGPD_DIAS) }}</p>
          </div>
          <BotaoBase :icone="Plus" @click="abrirNova">{{ tl.novaSolicitacao }}</BotaoBase>
        </header>
        <TabelaDados
          :itens="solicitacoes"
          :colunas="colunas"
          :legenda="tl.solicitacoes"
          :paginacao="paginacao"
          :carregando="carregandoSolicitacoes"
          :texto-vazio="tl.solicitacoesVazio"
          @pagina="carregarSolicitacoes"
        >
          <template #celula-protocolo="{ item }"><span class="numeros font-medium">{{ item.protocolo }}</span></template>
          <template #celula-tipo="{ item }">{{ tl.tipos[item.tipo] }}</template>
          <template #celula-status="{ item }">
            <EtiquetaStatus :texto="tl.status[item.status]" :tom="STATUS[item.status].tom" :icone="STATUS[item.status].icone" />
          </template>
          <template #celula-prazo="{ item }">
            <span class="numeros">{{ formatarData(item.prazo_em) }}</span>
            <span v-if="item.atrasada" class="ml-2 inline-flex items-center gap-1 text-xs text-perigo"><AlertTriangle class="h-3.5 w-3.5" aria-hidden="true" />{{ tl.atrasada }}</span>
          </template>
          <template #celula-resposta="{ item }">
            <span class="line-clamp-2 text-sm" :class="item.resposta ? 'text-texto' : 'text-texto-apagado'">{{ item.resposta ?? tl.semResposta }}</span>
          </template>
        </TabelaDados>
      </section>

      <section v-if="privacidade" class="superficie p-4 sm:p-5" aria-labelledby="lgpd-privacidade">
        <h2 id="lgpd-privacidade" class="text-base font-semibold text-texto">{{ tl.privacidade }}</h2>
        <p class="mb-3 text-sm text-texto-secundario">{{ tl.privacidadeDescricao }}</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <CaixaSelecao v-for="chave in chavesPrivacidade" :key="chave" v-model="privacidade[chave]" :rotulo="tl.privacidadeCampos[chave]" />
        </div>
        <div class="mt-4 flex justify-end">
          <BotaoBase :carregando="salvandoPrivacidade" @click="salvarPriv">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </section>

      <section v-if="podeTitular" class="superficie p-4 sm:p-5" aria-labelledby="lgpd-consentimentos">
        <h2 id="lgpd-consentimentos" class="text-base font-semibold text-texto">{{ tl.consentimentos }}</h2>
        <p class="mb-3 text-sm text-texto-secundario">{{ tl.consentimentosDescricao }}</p>
        <p v-if="consentimentos.length === 0" class="text-sm text-texto-apagado">{{ tl.consentimentosVazio }}</p>
        <ul v-else class="divide-y divide-borda">
          <li v-for="c in consentimentos" :key="c.base_legal_id" class="py-3 first:pt-0 last:pb-0">
            <CaixaSelecao :model-value="c.concedido" :rotulo="c.tratamento" :descricao="c.finalidade" @update:model-value="alternarConsentimento(c, $event)" />
          </li>
        </ul>
      </section>
    </div>

    <aside class="grid content-start gap-5">
      <section class="superficie p-4" aria-labelledby="lgpd-oque">
        <h2 id="lgpd-oque" class="flex items-center gap-2 text-base font-semibold text-texto"><Scale class="h-5 w-5 text-primaria" aria-hidden="true" />{{ tl.oQueE }}</h2>
        <p class="mt-2 text-sm text-texto-secundario">{{ tl.oQueETexto }}</p>
        <BotaoBase class="mt-3" variante="secundario" tamanho="sm" :icone="FileText" @click="politicaAberta = true">{{ tl.verPolitica }}</BotaoBase>
      </section>
      <section v-if="podeTitular" class="superficie p-4" aria-labelledby="lgpd-exportar">
        <h2 id="lgpd-exportar" class="text-base font-semibold text-texto">{{ tl.exportar }}</h2>
        <p class="mt-1 text-sm text-texto-secundario">{{ tl.exportarTexto }}</p>
        <BotaoBase class="mt-3" variante="secundario" tamanho="sm" :icone="Download" :carregando="exportando" @click="exportar">{{ tl.exportar }}</BotaoBase>
      </section>
      <section class="superficie p-4" aria-labelledby="lgpd-remocao">
        <h2 id="lgpd-remocao" class="text-base font-semibold text-texto">{{ tl.remocao }}</h2>
        <p class="mt-1 text-sm text-texto-secundario">{{ tl.remocaoTexto }}</p>
        <BotaoBase class="mt-3" variante="perigo" tamanho="sm" :icone="UserX" @click="abrirRemocao">{{ tl.remocao }}</BotaoBase>
      </section>
    </aside>

    <ModalBase :aberto="politicaAberta" :titulo="politica?.politica?.titulo ?? tl.politicaTitulo" largura="xl" @fechar="politicaAberta = false">
      <template v-if="politica?.politica">
        <p class="mb-3 text-xs text-texto-apagado">{{ tl.vigenteDesde(formatarData(politica.politica.vigente_desde)) }}</p>
        <div class="conteudo-rico text-sm text-texto-secundario" v-html="politica.politica.conteudo_html" />
      </template>
      <p v-else class="text-sm text-texto-apagado">{{ tl.politicaIndisponivel }}</p>
    </ModalBase>

    <ModalBase :aberto="novaAberta" :titulo="tl.novaSolicitacao" :descricao="tl.prazoDias(PRAZO_RESPOSTA_LGPD_DIAS)" @fechar="novaAberta = false">
      <form class="grid gap-4" novalidate @submit.prevent="enviarNova">
        <CampoSelecao v-model="tipoNovo" :opcoes="opcoesTipo" :rotulo="tl.tipo" obrigatorio :erro="erroTipo" :placeholder="t.comum.selecione" />
        <CampoAreaTexto v-model="descricaoNova" :rotulo="tl.descricao" :ajuda="tl.descricaoAjuda" :maxlength="2000" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="novaAberta = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="enviando" @click="enviarNova">{{ tl.enviarRemocao }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase :aberto="remocaoAberta" :titulo="tl.remocao" :descricao="tl.remocaoTexto" @fechar="remocaoAberta = false">
      <CampoAreaTexto v-model="descricaoNova" :rotulo="tl.remocaoDescricao" :ajuda="tl.remocaoAjuda" :maxlength="2000" />
      <template #rodape>
        <BotaoBase variante="secundario" @click="remocaoAberta = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase variante="perigo" :carregando="enviando" @click="enviarRemocao">{{ tl.enviarRemocao }}</BotaoBase>
      </template>
    </ModalBase>
  </div>
</template>
