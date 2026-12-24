<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { CheckCircle2, EyeOff, HandHeart, Heart, Laugh, Mail, PartyPopper, Pencil, Printer, ThumbsDown, ThumbsUp, Trash2, X, XCircle } from 'lucide-vue-next';
import { TipoReacao, type NoticiaDetalheDto, type NoticiaResumoDto, type ResumoReacoesDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import {
  avaliarUtil,
  buscarNoticia,
  buscarReacoes,
  decidirAprovacaoNoticia,
  despublicarNoticia,
  enviarNoticiaEmail,
  excluirNoticia,
  listarSugestoes,
  reagir,
} from '@/servicos/noticias';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData, formatarDataHora } from '@/utils/formatacao';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import CapaNoticia from '@/visoes/noticias/CapaNoticia.vue';
import ComentariosConteudo from '@/visoes/noticias/ComentariosConteudo.vue';

/** RF-NTC-03..07/09 e RN-NTC-01: leitura, reações, comentários, "foi útil?", imprimir, e-mail, sugestões e aprovação. */
const t = useMensagens();
const tn = t.noticias;
const td = tn.detalhe;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();
const toast = useToastStore();

const ICONES_REACAO = { CURTIR: ThumbsUp, AMEI: Heart, APOIO: HandHeart, PARABENS: PartyPopper, ENGRACADO: Laugh } as const;
const id = computed(() => Number(rota.params['id']));
const noticia = shallowRef<NoticiaDetalheDto | null>(null);
const reacoes = shallowRef<ResumoReacoesDto | null>(null);
const sugestoes = shallowRef<readonly NoticiaResumoDto[]>([]);
const carregando = ref(true);
const falhou = ref(false);
const avaliando = ref(false);
const emailAberto = ref(false);
const pessoaBusca = ref<PessoaEncontrada | null>(null);
const destinatarios = ref<PessoaEncontrada[]>([]);
const enviandoEmail = ref(false);
const excluindo = ref(false);
const processando = ref(false);

const acoes = computed<AcaoMenu[]>(() => {
  const n = noticia.value;
  if (!n) return [];
  const lista: AcaoMenu[] = [];
  if (n.aprovacao_pendente && auth.pode('NTC', 'APROVAR')) {
    lista.push({ rotulo: td.aprovar, icone: CheckCircle2, executar: () => void decidir(true) });
    lista.push({ rotulo: td.reprovar, icone: XCircle, executar: () => void decidir(false) });
  }
  if (n.pode_gerenciar) {
    lista.push({ rotulo: td.editar, icone: Pencil, executar: () => void roteador.push({ name: 'noticia-editar', params: { id: n.id } }) });
    if (n.status === 'PUBLICADO') lista.push({ rotulo: td.despublicar, icone: EyeOff, executar: () => void despublicar() });
    lista.push({ rotulo: td.excluir, icone: Trash2, perigo: true, executar: () => (excluindo.value = true) });
  }
  return lista;
});

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    noticia.value = await buscarNoticia(id.value);
    const [r, s] = await Promise.all([buscarReacoes(id.value).catch(() => null), listarSugestoes(id.value).catch(() => [])]);
    reacoes.value = r;
    sugestoes.value = s;
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function alternarReacao(tipo: TipoReacao): Promise<void> {
  try {
    reacoes.value = await reagir(id.value, reacoes.value?.minha === tipo ? null : tipo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function avaliar(util: boolean): Promise<void> {
  const n = noticia.value;
  if (!n) return;
  avaliando.value = true;
  try {
    noticia.value = { ...n, util: await avaliarUtil(n.id, util) };
    toast.sucesso(td.obrigado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    avaliando.value = false;
  }
}

watch(pessoaBusca, (p) => {
  if (!p) return;
  if (!destinatarios.value.some((d) => d.id === p.id)) destinatarios.value.push(p);
  pessoaBusca.value = null;
});

async function enviarEmail(): Promise<void> {
  if (!destinatarios.value.length) return;
  enviandoEmail.value = true;
  try {
    const r = await enviarNoticiaEmail(id.value, destinatarios.value.map((d) => d.id));
    toast.sucesso(td.enviados(r.enviados, r.ignorados));
    emailAberto.value = false;
    destinatarios.value = [];
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    enviandoEmail.value = false;
  }
}

async function decidir(aprovar: boolean): Promise<void> {
  try {
    noticia.value = await decidirAprovacaoNoticia(id.value, aprovar);
    toast.sucesso(aprovar ? td.aprovada : td.reprovada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function despublicar(): Promise<void> {
  try {
    noticia.value = await despublicarNoticia(id.value);
    toast.sucesso(td.despublicada);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarExclusao(): Promise<void> {
  processando.value = true;
  try {
    await excluirNoticia(id.value);
    toast.sucesso(td.excluida);
    await roteador.push({ name: 'noticias' });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

function imprimir(): void {
  window.print();
}

watch(id, () => void carregar(), { immediate: true });
</script>

<template>
  <LayoutModulo :titulo="tn.titulo" :migalhas="[{ rotulo: tn.titulo, para: '/noticias' }, { rotulo: noticia?.titulo ?? tn.titulo }]">
    <template v-if="noticia" #acoes>
      <div class="flex flex-wrap gap-2 print:hidden">
        <BotaoBase variante="secundario" :icone="Printer" @click="imprimir">{{ td.imprimir }}</BotaoBase>
        <BotaoBase variante="secundario" :icone="Mail" @click="emailAberto = true">{{ td.enviarEmail }}</BotaoBase>
        <MenuAcoes v-if="acoes.length" :rotulo="td.acoes" :acoes="acoes" />
      </div>
    </template>

    <EstadoCarregando v-if="carregando && !noticia" :linhas="8" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <div v-else-if="noticia" class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div class="flex min-w-0 flex-col gap-5">
        <article class="superficie overflow-hidden">
          <CapaNoticia v-if="noticia.possui_imagem" :noticia-id="noticia.id" :possui-imagem="true" :alt="noticia.imagem_alt" classe="aspect-[21/9]" />
          <div class="p-5 sm:p-8">
            <div class="flex flex-wrap items-center gap-2 text-sm text-texto-secundario">
              <span v-if="noticia.categoria" class="font-medium text-primaria">{{ noticia.categoria.nome }}</span>
              <EtiquetaStatus v-if="noticia.aprovacao_pendente" :texto="tn.aprovacaoPendente" tom="alerta" />
              <EtiquetaStatus v-else-if="noticia.status !== 'PUBLICADO'" :texto="tn.status[noticia.status]" tom="neutro" />
            </div>
            <h1 class="mt-2 font-titulo text-3xl font-bold leading-tight text-texto">{{ noticia.titulo }}</h1>
            <p v-if="noticia.resumo" class="mt-3 text-lg text-texto-secundario">{{ noticia.resumo }}</p>
            <p class="mt-4 text-sm text-texto-secundario">
              {{ tn.por(noticia.autor.nome) }} · <span class="tabular-nums">{{ formatarDataHora(noticia.publicado_em) }}</span>
              <span v-if="noticia.editado_em" class="tabular-nums"> · {{ td.atualizadoEm(formatarDataHora(noticia.editado_em)) }}</span>
              <span v-if="noticia.idioma !== 'pt-BR'"> · {{ td.idioma(noticia.idioma) }}</span>
            </p>
            <!-- Conteúdo já sanitizado pela API (LAC-09). -->
            <div class="conteudo-rico mt-6 text-texto" v-html="noticia.corpo_html" />
          </div>
          <div class="flex flex-col gap-4 border-t border-borda p-5 print:hidden sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div v-if="reacoes" role="group" :aria-label="td.reacoes" class="flex flex-wrap gap-1.5">
              <button
                v-for="tipo in Object.values(TipoReacao)"
                :key="tipo"
                type="button"
                :aria-pressed="reacoes.minha === tipo"
                :aria-label="td.reagir(td.tiposReacao[tipo])"
                :title="td.tiposReacao[tipo]"
                class="inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm tabular-nums transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primaria"
                :class="reacoes.minha === tipo ? 'border-primaria bg-primaria-suave text-primaria' : 'border-borda text-texto-secundario hover:bg-canvas'"
                @click="alternarReacao(tipo)"
              >
                <component :is="ICONES_REACAO[tipo]" class="size-4" aria-hidden="true" />
                {{ reacoes.por_tipo[tipo] ?? 0 }}
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <span class="text-texto-secundario">{{ td.util }}</span>
              <BotaoBase
                tamanho="sm"
                :variante="noticia.util.minha === true ? 'primario' : 'secundario'"
                :icone="ThumbsUp"
                :desabilitado="avaliando"
                :aria-pressed="noticia.util.minha === true"
                @click="avaliar(true)"
              >
                {{ td.sim }}
              </BotaoBase>
              <BotaoBase
                tamanho="sm"
                :variante="noticia.util.minha === false ? 'primario' : 'secundario'"
                :icone="ThumbsDown"
                :desabilitado="avaliando"
                :aria-pressed="noticia.util.minha === false"
                @click="avaliar(false)"
              >
                {{ td.nao }}
              </BotaoBase>
              <span v-if="noticia.pode_gerenciar" class="text-xs tabular-nums text-texto-apagado">{{ td.contagemUtil(noticia.util.sim, noticia.util.nao) }}</span>
            </div>
          </div>
        </article>
        <ComentariosConteudo :conteudo-id="noticia.id" />
      </div>

      <aside class="superficie self-start p-5 print:hidden" :aria-label="td.sugestoes">
        <h2 class="text-base font-semibold text-texto">{{ td.sugestoes }}</h2>
        <ul v-if="sugestoes.length" class="mt-3 flex flex-col gap-3">
          <li v-for="s in sugestoes" :key="s.id">
            <RouterLink :to="{ name: 'noticia-detalhe', params: { id: s.id } }" class="block rounded-lg focus-visible:outline-2 focus-visible:outline-primaria">
              <span class="block text-sm font-medium text-texto hover:text-primaria">{{ s.titulo }}</span>
              <span class="text-xs tabular-nums text-texto-apagado">{{ formatarData(s.publicado_em) }}</span>
            </RouterLink>
          </li>
        </ul>
        <p v-else class="mt-2 text-sm text-texto-apagado">{{ td.semSugestoes }}</p>
      </aside>
    </div>

    <ModalBase :aberto="emailAberto" :titulo="td.enviarEmailTitulo" largura="md" @fechar="emailAberto = false">
      <div class="flex flex-col gap-3">
        <BuscaPessoa v-model="pessoaBusca" :rotulo="td.destinatarios" :buscar="buscarUsuariosAtivos" :ignorar="destinatarios.map((d) => d.id)" obrigatorio />
        <ul v-if="destinatarios.length" class="flex flex-wrap gap-2">
          <li v-for="d in destinatarios" :key="d.id" class="inline-flex items-center gap-1 rounded-full bg-primaria-suave py-1 pl-3 pr-1 text-sm text-primaria-forte">
            {{ d.nome }}
            <button
              type="button"
              class="grid size-7 place-items-center rounded-full transition-colors duration-150 hover:bg-superficie focus-visible:outline-2 focus-visible:outline-primaria"
              :aria-label="t.comunicados.formulario.removerPessoa(d.nome)"
              @click="destinatarios = destinatarios.filter((x) => x.id !== d.id)"
            >
              <X class="size-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="emailAberto = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :icone="Mail" :carregando="enviandoEmail" :desabilitado="!destinatarios.length" @click="enviarEmail">{{ td.enviar }}</BotaoBase>
      </template>
    </ModalBase>

    <ConfirmacaoExclusao :aberto="excluindo" :titulo="td.excluir" :carregando="processando" @fechar="excluindo = false" @confirmar="confirmarExclusao" />
  </LayoutModulo>
</template>
