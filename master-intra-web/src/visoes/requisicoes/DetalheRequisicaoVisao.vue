<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  AcaoTramite,
  EscopoContatos,
  StatusRequisicao,
  TipoCampoFormulario,
  type EtiquetaRequisicaoDto,
  type RequisicaoDetalheDto,
  type RespostasFormulario,
  type TramitarRequisicaoEntrada,
} from '@master-intra/contratos';
import { CheckCircle2, Clock, Download, Edit3, Forward, MessageSquare, RotateCcw, Send, Tag, XCircle } from 'lucide-vue-next';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { formatarMoedaBrl, validarRespostasDinamicas } from '@/composables/useFormularioRequisicao';
import { useMensagens } from '@/composables/useMensagens';
import { listarColaboradores } from '@/servicos/contatos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  baixarAnexoRequisicao,
  buscarRequisicao,
  editarRequisicao,
  etiquetarRequisicao,
  listarEtiquetasRequisicao,
  tramitarRequisicao,
} from '@/servicos/requisicoes';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil, formatarDataHora, formatarTamanhoArquivo } from '@/utils/formatacao';
import CamposDinamicosRequisicao from './CamposDinamicosRequisicao.vue';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const idRequisicao = computed(() => Number(route.params['id']));
const requisicao = ref<RequisicaoDetalheDto | null>(null);
const etiquetasDisponiveis = ref<EtiquetaRequisicaoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const modalAcao = ref<'APROVAR' | 'REPROVAR' | 'DEVOLVER' | 'ENCAMINHAR' | 'COMENTAR' | 'CANCELAR' | null>(null);
const justificativa = ref('');
const erroJustificativa = ref('');
const encaminharPara = ref<PessoaEncontrada | null>(null);
const processandoAcao = ref(false);

const editando = ref(false);
const respostasEdicao = ref<RespostasFormulario>({});
const errosEdicao = ref<Record<string, string>>({});

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [det, etqs] = await Promise.all([buscarRequisicao(idRequisicao.value), listarEtiquetasRequisicao()]);
    requisicao.value = det;
    etiquetasDisponiveis.value = etqs;
    respostasEdicao.value = { ...det.respostas };
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await router.replace({ name: 'sem-acesso' });
      return;
    }
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function tomStatus(status: StatusRequisicao): TomStatus {
  if (status === StatusRequisicao.CONCLUIDA) return 'sucesso';
  if (status === StatusRequisicao.REPROVADA || status === StatusRequisicao.CANCELADA) return 'perigo';
  if (status === StatusRequisicao.DEVOLVIDA) return 'alerta';
  if (status === StatusRequisicao.EM_ANDAMENTO) return 'info';
  return 'neutro';
}

function formatarResposta(chave: string, tipo: TipoCampoFormulario): string {
  const valor = requisicao.value?.respostas[chave];
  if (valor === null || valor === undefined) return '—';
  if (tipo === TipoCampoFormulario.MOEDA && typeof valor === 'number') return formatarMoedaBrl(valor);
  if (tipo === TipoCampoFormulario.DATA && typeof valor === 'string') return formatarDataCivil(valor);
  if (Array.isArray(valor)) return valor.join(', ');
  return String(valor);
}

function abrirModalAcao(acao: typeof modalAcao.value): void {
  modalAcao.value = acao;
  justificativa.value = '';
  erroJustificativa.value = '';
  encaminharPara.value = null;
}

async function confirmarAcao(): Promise<void> {
  if (!requisicao.value || !modalAcao.value) return;
  const acao = modalAcao.value;
  const exigeJustificativa = acao === 'DEVOLVER' || acao === 'REPROVAR' || acao === 'COMENTAR';
  if (exigeJustificativa && !justificativa.value.trim()) {
    erroJustificativa.value = tr.detalhe.justificativaObrigatoria;
    return;
  }
  if (acao === 'ENCAMINHAR' && !encaminharPara.value) {
    erroJustificativa.value = t.comum.obrigatorio;
    return;
  }

  let entrada: TramitarRequisicaoEntrada;
  if (acao === 'APROVAR') entrada = { acao: AcaoTramite.APROVAR, justificativa: justificativa.value.trim() || undefined };
  else if (acao === 'REPROVAR') entrada = { acao: AcaoTramite.REPROVAR, justificativa: justificativa.value.trim() };
  else if (acao === 'DEVOLVER') entrada = { acao: AcaoTramite.DEVOLVER, justificativa: justificativa.value.trim() };
  else if (acao === 'ENCAMINHAR') {
    entrada = {
      acao: AcaoTramite.ENCAMINHAR,
      encaminhado_para_id: encaminharPara.value!.id,
      justificativa: justificativa.value.trim() || undefined,
    };
  } else if (acao === 'COMENTAR') entrada = { acao: AcaoTramite.COMENTAR, justificativa: justificativa.value.trim() };
  else entrada = { acao: AcaoTramite.CANCELAR, justificativa: justificativa.value.trim() || undefined };

  processandoAcao.value = true;
  try {
    requisicao.value = await tramitarRequisicao(requisicao.value.id, entrada);
    modalAcao.value = null;
    toast.mostrar('Movimentação registrada.', 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processandoAcao.value = false;
  }
}

async function arquivar(): Promise<void> {
  if (!requisicao.value) return;
  try {
    requisicao.value = await tramitarRequisicao(requisicao.value.id, { acao: AcaoTramite.ARQUIVAR });
    toast.mostrar('Requisição arquivada.', 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function salvarReenvio(): Promise<void> {
  if (!requisicao.value) return;
  const erros = validarRespostasDinamicas(requisicao.value.campos, respostasEdicao.value, t.comum.obrigatorio);
  errosEdicao.value = erros;
  if (Object.keys(erros).length > 0) return;
  processandoAcao.value = true;
  try {
    requisicao.value = await editarRequisicao(requisicao.value.id, {
      titulo: requisicao.value.titulo,
      observacoes_html: requisicao.value.observacoes_html,
      respostas: respostasEdicao.value,
      anexo_ids: requisicao.value.anexos.map((a) => a.id),
      enviar: true,
    });
    editando.value = false;
    toast.mostrar('Requisição reenviada.', 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    processandoAcao.value = false;
  }
}

async function alternarEtiqueta(etiquetaId: number): Promise<void> {
  if (!requisicao.value) return;
  const atuais = requisicao.value.etiquetas.map((e) => e.id);
  const proximas = atuais.includes(etiquetaId) ? atuais.filter((i) => i !== etiquetaId) : [...atuais, etiquetaId];
  try {
    const atualizadas = await etiquetarRequisicao(requisicao.value.id, proximas);
    requisicao.value = { ...requisicao.value, etiquetas: atualizadas };
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function baixarAnexo(anexoId: number, nome: string): Promise<void> {
  if (!requisicao.value) return;
  try {
    const blob = await baixarAnexoRequisicao(requisicao.value.id, anexoId);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const res = await listarColaboradores({ pagina: 1, escopo: EscopoContatos.TODOS, palavraChave: termo });
  return res.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.cargo?.nome ?? null }));
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="requisicao ? `#${requisicao.numero} — ${requisicao.titulo}` : tr.titulo"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: requisicao ? `#${requisicao.numero}` : '...' },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="8" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else-if="requisicao" class="grid gap-6 lg:grid-cols-12">
      <div class="space-y-6 lg:col-span-8">
        <section class="rounded-xl border border-borda bg-superficie p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <EtiquetaStatus :texto="tr.status[requisicao.status]" :tom="tomStatus(requisicao.status)" />
              <span v-if="requisicao.prazo_pausado" class="text-xs font-medium text-alerta">{{ tr.detalhe.prazoPausado }}</span>
              <span v-else-if="requisicao.atrasada" class="text-xs font-semibold text-perigo">{{ tr.detalhe.atrasada }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <BotaoBase
                v-if="requisicao.acoes.includes(AcaoTramite.ENVIAR) || requisicao.acoes.includes(AcaoTramite.REENVIAR)"
                variante="primario"
                :icone="Edit3"
                @click="editando = !editando"
              >
                {{ tr.detalhe.editarDevolvida }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.APROVAR)" variante="primario" :icone="CheckCircle2" @click="abrirModalAcao('APROVAR')">
                {{ tr.acoes.APROVAR }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.DEVOLVER)" variante="secundario" :icone="RotateCcw" @click="abrirModalAcao('DEVOLVER')">
                {{ tr.acoes.DEVOLVER }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.ENCAMINHAR)" variante="secundario" :icone="Forward" @click="abrirModalAcao('ENCAMINHAR')">
                {{ tr.acoes.ENCAMINHAR }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.REPROVAR)" variante="perigo" :icone="XCircle" @click="abrirModalAcao('REPROVAR')">
                {{ tr.acoes.REPROVAR }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.COMENTAR)" variante="secundario" :icone="MessageSquare" @click="abrirModalAcao('COMENTAR')">
                {{ tr.acoes.COMENTAR }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.CANCELAR)" variante="secundario" @click="abrirModalAcao('CANCELAR')">
                {{ tr.acoes.CANCELAR }}
              </BotaoBase>
              <BotaoBase v-if="requisicao.acoes.includes(AcaoTramite.ARQUIVAR)" variante="secundario" @click="arquivar">
                {{ tr.acoes.ARQUIVAR }}
              </BotaoBase>
            </div>
          </div>

          <div class="mt-5 border-t border-borda pt-4">
            <h2 class="text-sm font-semibold text-texto">{{ tr.detalhe.progresso }}</h2>
            <ol class="mt-3 flex flex-wrap items-center gap-3">
              <li v-for="passo in requisicao.progresso" :key="passo.id" class="flex items-center gap-2 rounded-lg border border-borda bg-canvas px-3 py-2 text-xs">
                <CheckCircle2 v-if="passo.situacao === 'CONCLUIDA'" class="h-4 w-4 text-sucesso" aria-hidden="true" />
                <XCircle v-else-if="passo.situacao === 'REPROVADA'" class="h-4 w-4 text-perigo" aria-hidden="true" />
                <Clock v-else-if="passo.situacao === 'ATUAL'" class="h-4 w-4 text-primaria" aria-hidden="true" />
                <span v-else class="h-2.5 w-2.5 rounded-full bg-borda" aria-hidden="true" />
                <span class="font-medium text-texto">{{ passo.nome }}</span>
              </li>
            </ol>
          </div>
        </section>

        <section v-if="editando" class="space-y-4 rounded-xl border border-primaria bg-superficie p-5">
          <h2 class="text-base font-semibold text-texto">{{ tr.detalhe.editarDevolvida }}</h2>
          <CamposDinamicosRequisicao v-model="respostasEdicao" :campos="requisicao.campos" :erros="errosEdicao" />
          <div class="flex justify-end gap-2">
            <BotaoBase variante="secundario" @click="editando = false">{{ t.comum.cancelar }}</BotaoBase>
            <BotaoBase :icone="Send" :carregando="processandoAcao" @click="salvarReenvio">{{ tr.acoes.REENVIAR }}</BotaoBase>
          </div>
        </section>

        <section v-else class="rounded-xl border border-borda bg-superficie p-5">
          <h2 class="text-base font-semibold text-texto">{{ tr.detalhe.respostas }}</h2>
          <dl class="mt-4 grid gap-4 sm:grid-cols-2">
            <div v-for="campo in requisicao.campos" :key="campo.chave" class="rounded-lg border border-borda bg-canvas p-3">
              <dt class="text-xs font-medium text-texto-secundario">{{ campo.rotulo }}</dt>
              <dd class="mt-1 text-sm font-medium text-texto">{{ formatarResposta(campo.chave, campo.tipo) }}</dd>
            </div>
          </dl>
          <div v-if="requisicao.observacoes_html" class="mt-4 border-t border-borda pt-4">
            <h3 class="text-xs font-medium text-texto-secundario">{{ tr.abertura.observacoes }}</h3>
            <div class="prose prose-sm mt-1 max-w-none text-texto" v-html="requisicao.observacoes_html" />
          </div>
          <div v-if="requisicao.anexos.length" class="mt-4 border-t border-borda pt-4">
            <h3 class="text-xs font-medium text-texto-secundario">{{ tr.abertura.anexos }}</h3>
            <ul class="mt-2 space-y-2">
              <li v-for="anexo in requisicao.anexos" :key="anexo.id" class="flex items-center justify-between rounded-lg border border-borda px-3 py-2 text-sm">
                <span>{{ anexo.nome }} ({{ formatarTamanhoArquivo(anexo.tamanho_bytes) }})</span>
                <BotaoBase variante="secundario" :icone="Download" @click="baixarAnexo(anexo.id, anexo.nome)">
                  Baixar
                </BotaoBase>
              </li>
            </ul>
          </div>
        </section>

        <section class="rounded-xl border border-borda bg-superficie p-5">
          <h2 class="text-base font-semibold text-texto">{{ tr.detalhe.historico }}</h2>
          <ol class="mt-4 space-y-3">
            <li v-for="tramite in requisicao.tramites" :key="tramite.id" class="rounded-lg border border-borda bg-canvas p-3 text-sm">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-semibold text-texto">
                  {{ tr.acoes[tramite.acao] }}
                  <span v-if="tramite.etapa" class="font-normal text-texto-secundario">· {{ tramite.etapa.nome }}</span>
                </span>
                <span class="numeros text-xs text-texto-apagado">{{ formatarDataHora(tramite.criado_em) }}</span>
              </div>
              <p class="mt-1 text-xs text-texto-secundario">
                {{ tramite.ator?.nome ?? 'Sistema' }}
                <span v-if="tramite.delegado_de"> (em delegação de {{ tramite.delegado_de.nome }})</span>
                <span v-if="tramite.encaminhado_para"> → {{ tramite.encaminhado_para.nome }}</span>
              </p>
              <p v-if="tramite.justificativa" class="mt-2 rounded bg-superficie px-3 py-2 text-sm text-texto">
                {{ tramite.justificativa }}
              </p>
            </li>
          </ol>
        </section>
      </div>

      <aside class="space-y-4 lg:col-span-4">
        <div class="rounded-xl border border-borda bg-superficie p-4 text-sm">
          <dl class="space-y-3">
            <div>
              <dt class="text-xs text-texto-apagado">Fluxo</dt>
              <dd class="font-medium text-texto">{{ requisicao.fluxo.nome }} (v{{ requisicao.versao }})</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Solicitante</dt>
              <dd class="font-medium text-texto">{{ requisicao.solicitante.nome }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Responsável atual</dt>
              <dd class="font-medium text-texto">{{ requisicao.responsavel?.nome ?? requisicao.responsavel_etapa ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Abertura</dt>
              <dd class="numeros text-texto-secundario">{{ formatarDataHora(requisicao.criado_em) }}</dd>
            </div>
            <div v-if="requisicao.prazo_em">
              <dt class="text-xs text-texto-apagado">Prazo da etapa</dt>
              <dd class="numeros font-medium" :class="requisicao.atrasada ? 'text-perigo' : 'text-texto'">
                {{ formatarDataHora(requisicao.prazo_em) }}
              </dd>
            </div>
          </dl>
        </div>

        <div v-if="etiquetasDisponiveis.length" class="rounded-xl border border-borda bg-superficie p-4">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-texto">
            <Tag class="h-4 w-4" aria-hidden="true" />
            {{ tr.etiquetas.titulo }}
          </h3>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              v-for="etq in etiquetasDisponiveis"
              :key="etq.id"
              type="button"
              class="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors"
              :class="requisicao.etiquetas.some((e) => e.id === etq.id) ? 'border-transparent text-white' : 'border-borda bg-canvas text-texto'"
              :style="requisicao.etiquetas.some((e) => e.id === etq.id) ? { backgroundColor: etq.cor } : undefined"
              @click="alternarEtiqueta(etq.id)"
            >
              {{ etq.nome }}
            </button>
          </div>
        </div>
      </aside>
    </div>

    <ModalBase
      :aberto="modalAcao !== null"
      :titulo="modalAcao ? tr.acoes[modalAcao] : ''"
      @fechar="modalAcao = null"
    >
      <div class="space-y-4">
        <BuscaPessoa
          v-if="modalAcao === 'ENCAMINHAR'"
          v-model="encaminharPara"
          :rotulo="tr.detalhe.encaminharPara"
          :buscar="buscarPessoas"
          obrigatorio
        />
        <CampoAreaTexto
          v-model="justificativa"
          :rotulo="tr.detalhe.justificativa"
          :obrigatorio="modalAcao === 'DEVOLVER' || modalAcao === 'REPROVAR' || modalAcao === 'COMENTAR'"
          :erro="erroJustificativa"
        />
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalAcao = null">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase
          :variante="modalAcao === 'REPROVAR' ? 'perigo' : 'primario'"
          :carregando="processandoAcao"
          @click="confirmarAcao"
        >
          {{ t.comum.confirmar }}
        </BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
