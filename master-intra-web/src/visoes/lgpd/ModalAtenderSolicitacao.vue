<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { UserCheck, UserX } from 'lucide-vue-next';
import { StatusSolicitacaoLgpd, type AtualizarSolicitacaoLgpdEntrada, type SolicitacaoLgpdDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarSolicitacao, eliminarTitular } from '@/servicos/lgpd';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type Status = (typeof StatusSolicitacaoLgpd)[keyof typeof StatusSolicitacaoLgpd];

/** RF-LGP-04/06: o encarregado assume, responde e, em pedidos de eliminação, anonimiza com confirmação reforçada. */
const props = defineProps<{ aberto: boolean; solicitacao: SolicitacaoLgpdDto | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();
const tl = t.lgpd;

const status = ref<Status | null>(null);
const resposta = ref('');
const assumir = ref(false);
const erroResposta = ref<string | undefined>();
const salvando = ref(false);
const confirmandoAnonimizacao = ref(false);
const anonimizando = ref(false);

const opcoesStatus = Object.values(StatusSolicitacaoLgpd).map((v) => ({ valor: v, rotulo: t.perfil.lgpd.status[v] }));
const ehResponsavel = computed(() => props.solicitacao?.responsavel_id === auth.usuario?.id);
const finalizando = computed(() => status.value === 'ATENDIDA' || status.value === 'NEGADA');

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto || !props.solicitacao) return;
    status.value = props.solicitacao.status;
    resposta.value = props.solicitacao.resposta ?? '';
    assumir.value = false;
    erroResposta.value = undefined;
  },
);

async function salvar(): Promise<void> {
  const s = props.solicitacao;
  if (!s) return;
  const texto = resposta.value.trim();
  if (finalizando.value && texto.length < 3) {
    erroResposta.value = tl.respostaObrigatoria;
    return;
  }
  erroResposta.value = undefined;
  const entrada: AtualizarSolicitacaoLgpdEntrada = {
    ...(status.value && status.value !== s.status ? { status: status.value } : {}),
    ...(texto.length >= 3 && texto !== (s.resposta ?? '') ? { resposta: texto } : {}),
    ...(assumir.value && auth.usuario ? { responsavel_id: auth.usuario.id } : {}),
  };
  if (Object.keys(entrada).length === 0) {
    emit('fechar');
    return;
  }
  salvando.value = true;
  try {
    await atualizarSolicitacao(s.id, entrada);
    toast.sucesso(tl.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function anonimizar(): Promise<void> {
  const s = props.solicitacao;
  if (!s) return;
  anonimizando.value = true;
  try {
    const r = await eliminarTitular(s.titular_id, 'ANONIMIZAR', s.id);
    toast.sucesso(tl.anonimizado(r.mantidos_por_obrigacao_legal.length));
    confirmandoAnonimizacao.value = false;
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    anonimizando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="solicitacao ? tl.modalTitulo(solicitacao.protocolo) : ''" largura="lg" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <div v-if="solicitacao" class="grid gap-4">
      <dl class="grid gap-3 rounded-xl bg-canvas p-3 text-sm sm:grid-cols-3">
        <div>
          <dt class="text-xs text-texto-apagado">{{ tl.colunas.tipo }}</dt>
          <dd class="text-texto">{{ t.perfil.lgpd.tipos[solicitacao.tipo] }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-apagado">{{ tl.colunas.titular }}</dt>
          <dd class="text-texto">{{ tl.titular(solicitacao.titular_id) }}</dd>
        </div>
        <div>
          <dt class="text-xs text-texto-apagado">{{ tl.colunas.prazo }}</dt>
          <dd class="numeros" :class="solicitacao.atrasada ? 'font-semibold text-perigo' : 'text-texto'">{{ formatarData(solicitacao.prazo_em) }}</dd>
        </div>
      </dl>
      <div>
        <p class="text-xs text-texto-apagado">{{ tl.descricaoTitular }} · {{ tl.aberta(formatarData(solicitacao.criado_em)) }}</p>
        <p class="mt-1 whitespace-pre-line text-sm text-texto">{{ solicitacao.descricao ?? tl.semDescricao }}</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2 sm:items-end">
        <CampoSelecao v-model="status" :opcoes="opcoesStatus" :rotulo="tl.colunas.status" obrigatorio />
        <BotaoBase v-if="!ehResponsavel" :variante="assumir ? 'primario' : 'secundario'" :icone="UserCheck" :aria-pressed="assumir" @click="assumir = !assumir">
          {{ tl.assumir }}
        </BotaoBase>
        <p v-else class="text-sm text-texto-secundario">{{ tl.colunas.responsavel }}: {{ tl.responsavelVoce }}</p>
      </div>
      <CampoAreaTexto v-model="resposta" :rotulo="tl.resposta" :obrigatorio="finalizando" :ajuda="tl.respostaAjuda" :maxlength="5000" :linhas="5" :erro="erroResposta" />

      <div v-if="solicitacao.tipo === 'ELIMINACAO'" class="rounded-xl border border-perigo/30 bg-perigo-suave p-3">
        <p class="text-sm text-texto">{{ tl.anonimizarTexto }}</p>
        <BotaoBase class="mt-2" variante="perigo" tamanho="sm" :icone="UserX" @click="confirmandoAnonimizacao = true">{{ tl.anonimizar }}</BotaoBase>
      </div>
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
  <ConfirmacaoExclusao
    :aberto="confirmandoAnonimizacao"
    :titulo="tl.anonimizarTitulo"
    :texto="tl.anonimizarTexto"
    exigir-digitacao
    :carregando="anonimizando"
    :rotulo-confirmar="tl.anonimizar"
    @fechar="confirmandoAnonimizacao = false"
    @confirmar="anonimizar"
  />
</template>
