<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Award, CheckSquare, Send, ThumbsUp, Trash2 } from 'lucide-vue-next';
import {
  SituacaoIdeia,
  type CampanhaDetalheDto,
  type ComentarioIdeiaDto,
  type IdeiaDetalheDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  avaliarIdeia,
  buscarCampanha,
  buscarIdeia,
  comentarIdeia,
  converterIdeiaEmTarefa,
  decidirIdeia,
  excluirComentarioIdeia,
  listarComentariosIdeia,
  premiarIdeia,
  votarIdeia,
} from '@/servicos/ideias';
import { extrairErro } from '@/servicos/erros';
import { listarColaboradores } from '@/servicos/contatos';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const t = useMensagens();
const ti = t.ideias;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();

const idIdeia = computed(() => Number(rota.params['id']));
const ideia = ref<IdeiaDetalheDto | null>(null);
const campanha = ref<CampanhaDetalheDto | null>(null);
const comentarios = shallowRef<readonly ComentarioIdeiaDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const novoComentario = ref('');

// Avaliação, decisão, premiação e tarefa
const notas = ref<Record<number, number>>({});
const decisaoSituacao = ref<typeof SituacaoIdeia.APROVADA | typeof SituacaoIdeia.RECUSADA | typeof SituacaoIdeia.IMPLANTADA>(SituacaoIdeia.APROVADA);
const mensagemDecisao = ref('');
const premioTexto = ref('');
const mensagemPremio = ref('');
const responsavelTarefa = ref<PessoaEncontrada | null>(null);
const prazoTarefa = ref<string | null>(null);

async function carregar(): Promise<void> {
  if (!Number.isInteger(idIdeia.value) || idIdeia.value <= 0) {
    await roteador.replace({ name: 'nao-encontrado' });
    return;
  }
  carregando.value = true;
  erro.value = null;
  try {
    const det = await buscarIdeia(idIdeia.value);
    ideia.value = det;
    const [camp, coms] = await Promise.all([
      buscarCampanha(det.campanha.id),
      listarComentariosIdeia(det.id),
    ]);
    campanha.value = camp;
    comentarios.value = coms.itens;
    const mapa: Record<number, number> = {};
    for (const c of camp.criterios) {
      const existente = det.minhas_notas.find((n) => n.criterio_id === c.id);
      mapa[c.id] = existente?.nota ?? 0;
    }
    notas.value = mapa;
  } catch (e) {
    const det = extrairErro(e);
    if (det.status === 404) {
      await roteador.replace({ name: 'nao-encontrado' });
      return;
    }
    erro.value = det.mensagem;
  } finally {
    carregando.value = false;
  }
}

watch(idIdeia, () => void carregar(), { immediate: true });

async function alternarVoto(): Promise<void> {
  if (!ideia.value) return;
  try {
    ideia.value = await votarIdeia(ideia.value.id, !ideia.value.votei);
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function enviarComentario(): Promise<void> {
  if (!ideia.value || !novoComentario.value.trim()) return;
  const c = await comentarIdeia(ideia.value.id, novoComentario.value.trim());
  comentarios.value = [...comentarios.value, c];
  novoComentario.value = '';
}

async function salvarAvaliacao(): Promise<void> {
  if (!ideia.value || !campanha.value) return;
  try {
    ideia.value = await avaliarIdeia(ideia.value.id, {
      notas: campanha.value.criterios.map((c) => ({ criterio_id: c.id, nota: notas.value[c.id] ?? 0 })),
    });
    toast.mostrar(t.comum.salvo, 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function enviarDecisao(): Promise<void> {
  if (!ideia.value || mensagemDecisao.value.trim().length < 3) return;
  try {
    ideia.value = await decidirIdeia(ideia.value.id, {
      situacao: decisaoSituacao.value,
      mensagem: mensagemDecisao.value.trim(),
    });
    mensagemDecisao.value = '';
    toast.mostrar(t.comum.salvo, 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function enviarPremio(): Promise<void> {
  if (!ideia.value || !premioTexto.value.trim() || !mensagemPremio.value.trim()) return;
  try {
    ideia.value = await premiarIdeia(ideia.value.id, {
      premio: premioTexto.value.trim(),
      mensagem: mensagemPremio.value.trim(),
    });
    premioTexto.value = '';
    mensagemPremio.value = '';
    toast.mostrar(t.comum.salvo, 'sucesso');
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function transformarEmTarefa(): Promise<void> {
  if (!ideia.value || !responsavelTarefa.value) return;
  try {
    ideia.value = await converterIdeiaEmTarefa(ideia.value.id, {
      responsavel_id: responsavelTarefa.value.id,
      prazo_em: prazoTarefa.value,
    });
    if (ideia.value.tarefa_id) {
      toast.mostrar(ti.tarefaGerada(ideia.value.tarefa_id), 'sucesso');
    }
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const r = await listarColaboradores({ pagina: 1, escopo: 'TODOS', nome: termo });
  return r.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.cargo?.nome ?? null }));
}
</script>

<template>
  <LayoutModulo
    :titulo="ideia?.titulo ?? ti.titulo"
    :migalhas="[
      { rotulo: ti.titulo, para: '/ideias' },
      ...(ideia ? [{ rotulo: ideia.campanha.titulo, para: `/ideias/campanhas/${ideia.campanha.id}` }] : []),
      { rotulo: ideia?.titulo ?? t.comum.detalhes },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <div v-else-if="ideia" class="space-y-6">
      <div class="superficie space-y-4 p-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <EtiquetaStatus :texto="ti.situacaoIdeia[ideia.situacao]" tom="info" />
            <p class="mt-2 text-xs text-texto-apagado">
              {{ ideia.anonima || !ideia.autor ? ti.anonima : ideia.autor.nome }} · {{ formatarDataHora(ideia.criado_em) }}
            </p>
          </div>
          <BotaoBase
            :variante="ideia.votei ? 'primario' : 'secundario'"
            :icone="ThumbsUp"
            :desabilitado="!ideia.pode_votar"
            @click="alternarVoto"
          >
            {{ ideia.votei ? ti.removerVoto : ti.votar }} ({{ ideia.total_votos }})
          </BotaoBase>
        </div>

        <p v-if="ideia.premio" class="rounded-lg bg-sucesso-suave px-3 py-2 text-sm font-semibold text-sucesso">
          {{ ideia.premio }}
        </p>

        <div class="conteudo-rico border-t border-borda pt-4" v-html="ideia.descricao_html" />
      </div>

      <!-- Retornos ao autor -->
      <section class="superficie p-5">
        <h2 class="text-base font-semibold text-texto">{{ ti.retornos }}</h2>
        <p v-if="ideia.retornos.length === 0" class="mt-2 text-sm text-texto-apagado">{{ ti.semRetornos }}</p>
        <ul v-else class="mt-3 space-y-2">
          <li v-for="(r, i) in ideia.retornos" :key="i" class="rounded-lg bg-canvas p-3 text-sm">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-texto">{{ ti.situacaoIdeia[r.situacao] }}</span>
              <span class="numeros text-xs text-texto-apagado">{{ formatarDataHora(r.criado_em) }}</span>
            </div>
            <p class="mt-1 text-texto-secundario">{{ r.mensagem }}</p>
          </li>
        </ul>
      </section>

      <!-- Avaliação, decisão, premiação e tarefa (para avaliadores/gestores) -->
      <section v-if="ideia.pode_avaliar && campanha" class="superficie space-y-5 p-5">
        <h2 class="text-base font-semibold text-texto">{{ ti.avaliacaoTitulo }}</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoNumero
            v-for="c in campanha.criterios"
            :key="c.id"
            :model-value="notas[c.id] ?? 0"
            :rotulo="`${c.nome} (peso ${c.peso})`"
            :minimo="0"
            :maximo="10"
            @update:model-value="(v) => { if (v !== null) notas[c.id] = v; }"
          />
        </div>
        <BotaoBase @click="salvarAvaliacao">{{ ti.salvarAvaliacao }}</BotaoBase>

        <div class="border-t border-borda pt-4 space-y-3">
          <h3 class="text-sm font-semibold text-texto">{{ ti.decisaoTitulo }}</h3>
          <div class="grid gap-3 sm:grid-cols-3">
            <CampoSelecao
              v-model="decisaoSituacao"
              :rotulo="t.comum.status"
              :opcoes="[
                { valor: SituacaoIdeia.APROVADA, rotulo: ti.situacaoIdeia.APROVADA },
                { valor: SituacaoIdeia.RECUSADA, rotulo: ti.situacaoIdeia.RECUSADA },
                { valor: SituacaoIdeia.IMPLANTADA, rotulo: ti.situacaoIdeia.IMPLANTADA },
              ]"
            />
            <div class="sm:col-span-2">
              <CampoTexto v-model="mensagemDecisao" :rotulo="ti.campos.mensagemRetorno" obrigatorio />
            </div>
          </div>
          <BotaoBase variante="secundario" @click="enviarDecisao">{{ t.comum.salvar }}</BotaoBase>
        </div>

        <div class="border-t border-borda pt-4 space-y-3">
          <h3 class="text-sm font-semibold text-texto">{{ ti.premiarTitulo }}</h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <CampoTexto v-model="premioTexto" :rotulo="ti.campos.premio" />
            <CampoTexto v-model="mensagemPremio" :rotulo="ti.campos.mensagemRetorno" />
          </div>
          <BotaoBase variante="secundario" :icone="Award" @click="enviarPremio">{{ ti.premiarTitulo }}</BotaoBase>
        </div>

        <div v-if="!ideia.tarefa_id" class="border-t border-borda pt-4 space-y-3">
          <h3 class="text-sm font-semibold text-texto">{{ ti.transformarTarefa }}</h3>
          <div class="grid gap-3 sm:grid-cols-2">
            <BuscaPessoa v-model="responsavelTarefa" :rotulo="ti.campos.responsavel" :buscar="buscarPessoas" />
            <CampoData v-model="prazoTarefa" :rotulo="ti.campos.prazoTarefa" com-hora />
          </div>
          <BotaoBase :icone="CheckSquare" :desabilitado="!responsavelTarefa" @click="transformarEmTarefa">{{ ti.transformarTarefa }}</BotaoBase>
        </div>
        <p v-else class="text-sm font-semibold text-sucesso">{{ ti.tarefaGerada(ideia.tarefa_id) }}</p>
      </section>

      <!-- Comentários -->
      <section class="superficie space-y-4 p-5">
        <h2 class="text-base font-semibold text-texto">{{ ti.comentarios }}</h2>
        <form class="space-y-2" @submit.prevent="enviarComentario">
          <CampoAreaTexto v-model="novoComentario" :rotulo="ti.enviarComentario" :linhas="2" />
          <BotaoBase tipo="submit" :icone="Send">{{ ti.enviarComentario }}</BotaoBase>
        </form>
        <ul class="space-y-2">
          <li v-for="c in comentarios" :key="c.id" class="flex items-start justify-between gap-2 rounded-lg bg-canvas p-3 text-sm">
            <div>
              <p class="font-semibold text-texto">{{ c.autor.nome }} <span class="numeros text-xs font-normal text-texto-apagado">{{ formatarDataHora(c.criado_em) }}</span></p>
              <p class="mt-1 text-texto-secundario">{{ c.texto }}</p>
            </div>
            <button
              v-if="c.pode_excluir"
              type="button"
              class="text-texto-apagado hover:text-perigo"
              :aria-label="t.comum.excluir"
              @click="excluirComentarioIdeia(ideia.id, c.id).then(() => { comentarios = comentarios.filter((x) => x.id !== c.id); })"
            >
              <Trash2 class="h-4 w-4" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </LayoutModulo>
</template>
