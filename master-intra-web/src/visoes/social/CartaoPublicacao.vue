<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { RouterLink } from 'vue-router';
import { BarChart3, CalendarClock, EyeOff, Flag, Pencil, Pin, PinOff, Sparkles, Trash2 } from 'lucide-vue-next';
import type { PublicacaoDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { denunciarPublicacao, desafixarPublicacao, editarPublicacao, excluirPublicacao, fixarPublicacao } from '@/servicos/social';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora, formatarRelativo } from '@/utils/formatacao';
import ComentariosPublicacao from '@/visoes/social/ComentariosPublicacao.vue';
import MidiaPublicacao from '@/visoes/social/MidiaPublicacao.vue';
import ModalMotivo from '@/visoes/social/ModalMotivo.vue';
import ReacoesPublicacao from '@/visoes/social/ReacoesPublicacao.vue';

/** RF-SOC-05..12: cartão com reações, comentários, edição ("editado"), exclusão, denúncia e fixação. */
const props = withDefaults(defineProps<{ pub: PublicacaoDto; fixada?: boolean }>(), { fixada: false });
const emit = defineEmits<{ atualizada: [pub: PublicacaoDto]; removida: [id: number] }>();
const t = useMensagens();
const tc = t.social.cartao;
const auth = useAuthStore();
const toast = useToastStore();
const idTitulo = useId();

const editando = ref(false);
const textoEdicao = ref('');
const salvando = ref(false);
const confirmarExclusao = ref(false);
const excluindo = ref(false);
const denunciando = ref(false);
const enviandoDenuncia = ref(false);
const fixando = ref(false);
const fixarAte = ref<string | null>(null);
const erroFixar = ref<string | undefined>();
const enviandoFixar = ref(false);

const moderador = computed(() => auth.pode('SOC', 'GERENCIAR'));
const propria = computed(() => props.pub.autor.id === auth.usuario?.id);
const podeEditar = computed(() => props.pub.pode_editar);
const podeExcluir = computed(() => props.pub.pode_editar || moderador.value);
const podeDenunciar = computed(() => !propria.value && props.pub.moderacao === 'VISIVEL');
const acoes = computed<AcaoMenu[]>(() => {
  const lista: AcaoMenu[] = [];
  if (podeEditar.value) lista.push({ rotulo: tc.editar, icone: Pencil, executar: iniciarEdicao });
  if (moderador.value) lista.push(props.fixada ? { rotulo: tc.desafixar, icone: PinOff, executar: () => void desafixar() } : { rotulo: tc.fixar, icone: Pin, executar: abrirFixar });
  if (podeDenunciar.value) lista.push({ rotulo: tc.denunciar, icone: Flag, executar: () => (denunciando.value = true) });
  if (podeExcluir.value) lista.push({ rotulo: tc.excluir, icone: Trash2, perigo: true, executar: () => (confirmarExclusao.value = true) });
  return lista;
});

function iniciarEdicao(): void {
  textoEdicao.value = props.pub.texto;
  editando.value = true;
}

async function salvarEdicao(): Promise<void> {
  const limpo = textoEdicao.value.trim();
  if (!limpo || salvando.value) return;
  salvando.value = true;
  try {
    const nova = await editarPublicacao(props.pub.id, limpo, props.pub.mencoes.map((m) => m.id));
    editando.value = false;
    toast.sucesso(tc.editadoSucesso);
    emit('atualizada', nova);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function excluir(): Promise<void> {
  excluindo.value = true;
  try {
    await excluirPublicacao(props.pub.id);
    confirmarExclusao.value = false;
    toast.sucesso(tc.excluida);
    emit('removida', props.pub.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

async function denunciar(motivo: string): Promise<void> {
  enviandoDenuncia.value = true;
  try {
    const r = await denunciarPublicacao(props.pub.id, motivo);
    denunciando.value = false;
    toast.sucesso(r.oculta ? tc.ocultadaPorDenuncia : tc.denunciada);
    if (r.oculta && !moderador.value) emit('removida', props.pub.id);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviandoDenuncia.value = false;
  }
}

async function confirmarFixar(): Promise<void> {
  if (!fixarAte.value || new Date(fixarAte.value).getTime() <= Date.now()) {
    erroFixar.value = tc.erroFixar;
    return;
  }
  enviandoFixar.value = true;
  try {
    const nova = await fixarPublicacao(props.pub.id, fixarAte.value);
    fixando.value = false;
    toast.sucesso(tc.fixadaSucesso);
    emit('atualizada', nova);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviandoFixar.value = false;
  }
}

async function desafixar(): Promise<void> {
  try {
    const nova = await desafixarPublicacao(props.pub.id);
    toast.sucesso(tc.desafixadaSucesso);
    emit('atualizada', nova);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function abrirFixar(): void {
  fixarAte.value = null;
  erroFixar.value = undefined;
  fixando.value = true;
}
</script>

<template>
  <article class="superficie p-3 sm:p-4" :aria-labelledby="idTitulo">
    <header class="flex items-start gap-3">
      <Avatar :nome="pub.autor.nome" tamanho="sm" />
      <div class="min-w-0 flex-1">
        <p :id="idTitulo" class="text-sm text-texto">
          <RouterLink :to="`/perfil/${pub.autor.id}`" class="font-semibold hover:underline">{{ pub.autor.nome }}</RouterLink>
          <template v-if="pub.alvo">
            <span class="text-texto-secundario">{{ ` ${tc.para} ` }}</span>
            <RouterLink :to="`/perfil/${pub.alvo.id}`" class="font-semibold hover:underline">{{ pub.alvo.nome }}</RouterLink>
          </template>
        </p>
        <p class="text-xs text-texto-apagado">
          <time v-if="pub.publicado_em" :datetime="pub.publicado_em" :title="formatarDataHora(pub.publicado_em)">{{ formatarRelativo(pub.publicado_em) }}</time>
          <span v-if="pub.editado_em"> · {{ tc.editado }}</span>
        </p>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-1.5">
        <EtiquetaStatus v-if="fixada" :texto="tc.fixada" tom="info" :icone="Pin" />
        <EtiquetaStatus v-if="pub.agendada" :texto="tc.agendada" tom="alerta" :icone="CalendarClock" />
        <EtiquetaStatus v-if="pub.moderacao === 'OCULTA'" :texto="tc.oculta" tom="perigo" :icone="EyeOff" />
        <EtiquetaStatus v-if="pub.origem_automatica" :texto="tc.automatica[pub.origem_automatica]" tom="sucesso" :icone="Sparkles" />
        <MenuAcoes v-if="acoes.length" :rotulo="tc.acoes" :acoes="acoes" />
      </div>
    </header>

    <form v-if="editando" class="mt-3 flex flex-col gap-2" @submit.prevent="salvarEdicao">
      <label :for="`${idTitulo}-edicao`" class="sr-only">{{ tc.editar }}</label>
      <textarea :id="`${idTitulo}-edicao`" v-model="textoEdicao" rows="3" maxlength="5000" class="entrada-base w-full resize-y" />
      <div class="flex justify-end gap-2">
        <BotaoBase variante="secundario" tamanho="sm" @click="editando = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" tamanho="sm" :carregando="salvando" :desabilitado="!textoEdicao.trim()">{{ tc.salvarEdicao }}</BotaoBase>
      </div>
    </form>
    <p v-else class="mt-2 whitespace-pre-line break-words text-sm text-texto">{{ pub.texto }}</p>

    <p v-if="pub.mencoes.length" class="mt-2 flex flex-wrap gap-1.5 text-xs" :aria-label="tc.marcados">
      <RouterLink v-for="m in pub.mencoes" :key="m.id" :to="`/perfil/${m.id}`" class="rounded-full bg-primaria-suave px-2.5 py-0.5 font-medium text-primaria hover:underline">@{{ m.nome }}</RouterLink>
    </p>

    <div v-if="pub.midias.length" class="mt-3 grid gap-2" :class="pub.midias.length > 1 ? 'grid-cols-2' : 'grid-cols-1'">
      <MidiaPublicacao v-for="(m, i) in pub.midias" :key="m.anexo_id" :anexo-id="m.anexo_id" :indice="i + 1" :permitir-download="pub.origem_automatica !== null" />
    </div>

    <div v-if="pub.enquete_id" class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-borda bg-canvas px-3 py-2">
      <p class="flex items-center gap-2 text-sm text-texto-secundario"><BarChart3 class="size-4" aria-hidden="true" />{{ tc.enqueteAnexa }}</p>
      <RouterLink :to="`/enquetes/${pub.enquete_id}`" class="text-sm font-semibold text-primaria hover:underline">{{ tc.responderEnquete }}</RouterLink>
    </div>

    <footer v-if="pub.publicado_em && !pub.agendada" class="mt-3 flex flex-wrap items-start gap-2 border-t border-borda pt-2">
      <ReacoesPublicacao :conteudo-id="pub.id" />
      <ComentariosPublicacao :conteudo-id="pub.id" class="min-w-0 flex-1 basis-full sm:basis-auto" />
    </footer>

    <ConfirmacaoExclusao :aberto="confirmarExclusao" :titulo="tc.confirmarExclusao" :texto="tc.textoExclusao" :carregando="excluindo" @fechar="confirmarExclusao = false" @confirmar="excluir" />
    <ModalMotivo
      :aberto="denunciando"
      :titulo="t.social.motivo.tituloDenuncia"
      :descricao="t.social.motivo.descricaoDenuncia"
      :rotulo-confirmar="tc.denunciar"
      :carregando="enviandoDenuncia"
      @fechar="denunciando = false"
      @confirmar="denunciar"
    />
    <ModalBase :aberto="fixando" :titulo="tc.fixar" largura="sm" @fechar="fixando = false">
      <CampoData v-model="fixarAte" :rotulo="tc.fixarAte" com-hora obrigatorio :erro="erroFixar" />
      <template #rodape>
        <BotaoBase variante="secundario" @click="fixando = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="enviandoFixar" @click="confirmarFixar">{{ tc.fixar }}</BotaoBase>
      </template>
    </ModalBase>
  </article>
</template>
