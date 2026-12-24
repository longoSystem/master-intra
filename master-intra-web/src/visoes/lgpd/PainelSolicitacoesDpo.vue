<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertTriangle } from 'lucide-vue-next';
import {
  StatusSolicitacaoLgpd,
  TipoSolicitacaoLgpd,
  type PaginacaoMeta,
  type SolicitacaoLgpdDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import ModalAtenderSolicitacao from '@/visoes/lgpd/ModalAtenderSolicitacao.vue';
import { VISUAL_SOLICITACAO } from '@/visoes/lgpd/statusLgpd';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { listarSolicitacoes } from '@/servicos/lgpd';
import { useAuthStore } from '@/stores/auth';
import { formatarData } from '@/utils/formatacao';

type Status = (typeof StatusSolicitacaoLgpd)[keyof typeof StatusSolicitacaoLgpd];
type Tipo = (typeof TipoSolicitacaoLgpd)[keyof typeof TipoSolicitacaoLgpd];

/** RF-LGP-04: fila do encarregado com protocolo, prazo, responsável e resposta. */
const props = defineProps<{ podeGerenciar: boolean }>();
const emit = defineEmits<{ alterado: [] }>();
const t = useMensagens();
const auth = useAuthStore();
const tl = t.lgpd;

const status = ref<Status | null>(null);
const tipo = ref<Tipo | null>(null);
const atrasadas = ref(false);
const pagina = ref(1);
const itens = ref<SolicitacaoLgpdDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref<string | null>(null);
const selecionada = ref<SolicitacaoLgpdDto | null>(null);

const opcoesStatus = Object.values(StatusSolicitacaoLgpd).map((v) => ({ valor: v, rotulo: t.perfil.lgpd.status[v] }));
const opcoesTipo = Object.values(TipoSolicitacaoLgpd).map((v) => ({ valor: v, rotulo: t.perfil.lgpd.tipos[v] }));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'protocolo', rotulo: tl.colunas.protocolo },
  { chave: 'titular', rotulo: tl.colunas.titular },
  { chave: 'tipo', rotulo: tl.colunas.tipo },
  { chave: 'status', rotulo: tl.colunas.status },
  { chave: 'prazo', rotulo: tl.colunas.prazo },
  { chave: 'responsavel', rotulo: tl.colunas.responsavel },
  ...(props.podeGerenciar ? [{ chave: 'acoes', rotulo: tl.colunas.acoes, classe: 'text-right' }] : []),
]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarSolicitacoes({
      pagina: pagina.value,
      ...(status.value ? { status: status.value } : {}),
      ...(tipo.value ? { tipo: tipo.value } : {}),
      atrasadas: atrasadas.value,
    });
    itens.value = r.itens;
    paginacao.value = r.paginacao;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function responsavel(s: SolicitacaoLgpdDto): string {
  if (s.responsavel_id === null) return tl.semResponsavel;
  return s.responsavel_id === auth.usuario?.id ? tl.responsavelVoce : tl.titular(s.responsavel_id);
}

function irPara(p: number): void {
  pagina.value = p;
  void carregar();
}

function aoSalvar(): void {
  selecionada.value = null;
  void carregar();
  emit('alterado');
}

watch([status, tipo, atrasadas], () => irPara(1));
onMounted(carregar);
</script>

<template>
  <TabelaDados
    :itens="itens"
    :colunas="colunas"
    :legenda="tl.abas.solicitacoes"
    :paginacao="paginacao"
    :carregando="carregando"
    :erro="erro"
    :texto-vazio="tl.vazio"
    @pagina="irPara"
    @tentar="carregar"
  >
    <template #ferramentas>
      <div class="grid w-full gap-3 sm:grid-cols-[12rem_14rem_auto] sm:items-end">
        <CampoSelecao v-model="status" :opcoes="opcoesStatus" :rotulo="tl.filtros.status" :placeholder="tl.filtros.todas" />
        <CampoSelecao v-model="tipo" :opcoes="opcoesTipo" :rotulo="tl.filtros.tipo" :placeholder="tl.filtros.todos" />
        <div class="pb-2"><CaixaSelecao v-model="atrasadas" :rotulo="tl.filtros.somenteAtrasadas" /></div>
      </div>
    </template>
    <template #celula-protocolo="{ item }"><span class="numeros font-medium">{{ item.protocolo }}</span></template>
    <template #celula-titular="{ item }">{{ tl.titular(item.titular_id) }}</template>
    <template #celula-tipo="{ item }">{{ t.perfil.lgpd.tipos[item.tipo] }}</template>
    <template #celula-status="{ item }">
      <EtiquetaStatus :texto="t.perfil.lgpd.status[item.status]" :tom="VISUAL_SOLICITACAO[item.status].tom" :icone="VISUAL_SOLICITACAO[item.status].icone" />
    </template>
    <template #celula-prazo="{ item }">
      <span class="numeros">{{ formatarData(item.prazo_em) }}</span>
      <span v-if="item.atrasada" class="ml-2 inline-flex items-center gap-1 text-xs font-medium text-perigo"><AlertTriangle class="h-3.5 w-3.5" aria-hidden="true" />{{ t.perfil.lgpd.atrasada }}</span>
    </template>
    <template #celula-responsavel="{ item }">{{ responsavel(item) }}</template>
    <template #celula-acoes="{ item }">
      <BotaoBase variante="secundario" tamanho="sm" @click="selecionada = item">{{ tl.atender }}</BotaoBase>
    </template>
  </TabelaDados>
  <ModalAtenderSolicitacao :aberto="selecionada !== null" :solicitacao="selecionada" @fechar="selecionada = null" @salvo="aoSalvar" />
</template>
