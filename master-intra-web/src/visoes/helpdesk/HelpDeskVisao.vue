<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ModuloCodigo, NivelImpactoUrgencia, StatusChamado } from '@master-intra/contratos';
import { BookOpen, Clock, LifeBuoy, Plus } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { calcularSlaVisual, useHelpDesk } from '@/composables/useHelpDesk';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { salvarCategoriaHelpDesk, salvarGrupoHelpDesk } from '@/servicos/helpdesk';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import NaoEncontradoVisao from '@/visoes/NaoEncontradoVisao.vue';

type AbaHelpDesk = 'meus' | 'fila' | 'painel' | 'configuracoes';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  grupos,
  categorias,
  chamados,
  sugestoes,
  painel,
  carregando,
  erro,
  naoEncontrado,
  carregarCatalogos,
  buscarSugestoes,
  carregarChamados,
  abrirChamado,
  carregarPainel,
} = useHelpDesk();

const podeCriar = computed(() => auth.pode(ModuloCodigo.HLP, 'CRIAR'));
const podeGerenciar = computed(() => auth.pode(ModuloCodigo.HLP, 'GERENCIAR'));
const aba = ref<AbaHelpDesk>('meus');

const abas = computed<readonly Aba<AbaHelpDesk>[]>(() => {
  const lista: Aba<AbaHelpDesk>[] = [
    { valor: 'meus', rotulo: t.helpdesk.abas.meus },
    { valor: 'fila', rotulo: t.helpdesk.abas.fila },
  ];
  if (podeGerenciar.value) {
    lista.push(
      { valor: 'painel', rotulo: t.helpdesk.abas.painel },
      { valor: 'configuracoes', rotulo: t.helpdesk.abas.configuracoes },
    );
  }
  return lista;
});

const modalChamadoAberto = ref(false);
const grupoId = ref('');
const categoriaId = ref('');
const titulo = ref('');
const descricao = ref('');
const impacto = ref<NivelImpactoUrgencia>(NivelImpactoUrgencia.MEDIO);
const urgencia = ref<NivelImpactoUrgencia>(NivelImpactoUrgencia.MEDIO);

const novoGrupoNome = ref('');
const novaCatNome = ref('');
const novaCatGrupoId = ref('');

const categoriasFiltradas = computed(() =>
  grupoId.value ? categorias.value.filter((c) => c.grupo_id === Number(grupoId.value)) : categorias.value,
);

watch(titulo, (valor) => {
  void buscarSugestoes(valor);
});

watch(aba, (nova) => {
  if (nova === 'meus') void carregarChamados({ meus: true });
  else if (nova === 'fila') void carregarChamados({ meus: false });
  else if (nova === 'painel') void carregarPainel();
});

async function submeterChamado(): Promise<void> {
  if (!grupoId.value || !categoriaId.value || !titulo.value.trim() || !descricao.value.trim()) return;
  try {
    await abrirChamado({
      grupo_id: Number(grupoId.value),
      categoria_id: Number(categoriaId.value),
      titulo: titulo.value.trim(),
      descricao_html: descricao.value.trim(),
      impacto: impacto.value,
      urgencia: urgencia.value,
    });
    modalChamadoAberto.value = false;
    titulo.value = '';
    descricao.value = '';
    toast.sucesso('Chamado aberto com sucesso.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function criarGrupo(): Promise<void> {
  if (!novoGrupoNome.value.trim()) return;
  try {
    await salvarGrupoHelpDesk({ nome: novoGrupoNome.value.trim(), ativo: true, membros_ids: [], coordenadores_ids: [] });
    novoGrupoNome.value = '';
    await carregarCatalogos();
    toast.sucesso('Grupo cadastrado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function criarCategoria(): Promise<void> {
  if (!novaCatNome.value.trim() || !novaCatGrupoId.value) return;
  try {
    await salvarCategoriaHelpDesk({
      grupo_id: Number(novaCatGrupoId.value),
      nome: novaCatNome.value.trim(),
      sla_resposta_minutos: 60,
      sla_solucao_minutos: 480,
      ativo: true,
    });
    novaCatNome.value = '';
    await carregarCatalogos();
    toast.sucesso('Categoria cadastrada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(async () => {
  await carregarCatalogos();
  if (!naoEncontrado.value) {
    await carregarChamados({ meus: true });
  }
});
</script>

<template>
  <NaoEncontradoVisao v-if="naoEncontrado" />

  <LayoutModulo
    v-else
    :titulo="t.helpdesk.titulo"
    :subtitulo="t.helpdesk.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.helpdesk.titulo }]"
    :pode-adicionar="podeCriar"
    :rotulo-adicionar="t.helpdesk.novoChamado"
    @adicionar="modalChamadoAberto = true"
  >
    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.helpdesk.titulo" />

    <section v-if="aba === 'meus' || aba === 'fila'" class="mt-5 space-y-3">
      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarChamados({ meus: aba === 'meus' })" />
      <EstadoVazio v-else-if="chamados.length === 0" :icone="LifeBuoy" :titulo="t.helpdesk.vazio" />

      <ul v-else class="space-y-2">
        <li v-for="ch in chamados" :key="ch.id">
          <RouterLink
            :to="`/help-desk/${ch.id}`"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[border-color] duration-150 hover:border-primaria"
          >
            <div class="min-w-0 flex-1 space-y-1">
              <p class="truncate text-sm font-bold text-texto">#{{ ch.numero }} · {{ ch.titulo }}</p>
              <p class="text-xs text-texto-secundario">
                {{ ch.grupo_nome }} · {{ ch.categoria_nome }} · Prioridade {{ ch.prioridade }}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <EtiquetaStatus
                :texto="calcularSlaVisual(ch).texto"
                :tom="calcularSlaVisual(ch).tom"
                :icone="Clock"
              />
              <EtiquetaStatus
                :texto="ch.status"
                :tom="ch.status === StatusChamado.RESOLVIDO || ch.status === StatusChamado.ENCERRADO ? 'sucesso' : 'info'"
              />
              <span class="text-xs tabular-nums text-texto-apagado">{{ formatarDataHora(ch.criado_em) }}</span>
            </div>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'painel'" class="mt-5">
      <div v-if="painel" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-xl border border-borda bg-superficie p-5">
          <p class="text-xs text-texto-apagado">Total de chamados</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-texto">{{ painel.total }}</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-5">
          <p class="text-xs text-texto-apagado">SLA 1ª resposta</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-sucesso">{{ painel.cumprimento_sla_resposta_percentual }}%</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-5">
          <p class="text-xs text-texto-apagado">SLA solução</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-primaria">{{ painel.cumprimento_sla_solucao_percentual }}%</p>
        </div>
        <div class="rounded-xl border border-borda bg-superficie p-5">
          <p class="text-xs text-texto-apagado">Satisfação média</p>
          <p class="mt-1 text-2xl font-bold tabular-nums text-texto">
            {{ painel.nota_media_satisfacao !== null ? `${painel.nota_media_satisfacao}/5` : '-' }}
          </p>
        </div>
      </div>
    </section>

    <section v-else-if="aba === 'configuracoes'" class="mt-5 grid gap-5 lg:grid-cols-2">
      <div class="rounded-xl border border-borda bg-superficie p-4 space-y-3">
        <h2 class="text-sm font-bold text-texto">Grupos de atendimento</h2>
        <form class="flex gap-2" @submit.prevent="criarGrupo">
          <CampoTexto v-model="novoGrupoNome" rotulo="Nome do grupo" class="flex-1" obrigatorio />
          <div class="flex items-end"><BotaoBase tipo="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase></div>
        </form>
        <ul class="space-y-1 text-sm">
          <li v-for="g in grupos" :key="g.id" class="rounded bg-canvas px-3 py-2">{{ g.nome }}</li>
        </ul>
      </div>

      <div class="rounded-xl border border-borda bg-superficie p-4 space-y-3">
        <h2 class="text-sm font-bold text-texto">Categorias</h2>
        <form class="space-y-2" @submit.prevent="criarCategoria">
          <CampoSelecao
            v-model="novaCatGrupoId"
            :rotulo="t.helpdesk.campos.grupo"
            obrigatorio
            :opcoes="grupos.map((g) => ({ valor: String(g.id), rotulo: g.nome }))"
          />
          <div class="flex gap-2">
            <CampoTexto v-model="novaCatNome" rotulo="Nome da categoria" class="flex-1" obrigatorio />
            <div class="flex items-end"><BotaoBase tipo="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase></div>
          </div>
        </form>
        <ul class="space-y-1 text-sm">
          <li v-for="c in categorias" :key="c.id" class="rounded bg-canvas px-3 py-2">
            {{ c.nome }} (SLA {{ c.sla_solucao_minutos }} min)
          </li>
        </ul>
      </div>
    </section>

    <ModalBase :aberto="modalChamadoAberto" :titulo="t.helpdesk.novoChamado" largura="lg" @fechar="modalChamadoAberto = false">
      <form class="space-y-4" @submit.prevent="submeterChamado">
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoSelecao
            v-model="grupoId"
            :rotulo="t.helpdesk.campos.grupo"
            obrigatorio
            :opcoes="grupos.map((g) => ({ valor: String(g.id), rotulo: g.nome }))"
          />
          <CampoSelecao
            v-model="categoriaId"
            :rotulo="t.helpdesk.campos.categoria"
            obrigatorio
            :opcoes="categoriasFiltradas.map((c) => ({ valor: String(c.id), rotulo: c.nome }))"
          />
        </div>
        <CampoTexto v-model="titulo" :rotulo="t.helpdesk.campos.titulo" obrigatorio />

        <div v-if="sugestoes.length" class="rounded-xl border border-primaria/30 bg-primaria-suave/40 p-3">
          <p class="flex items-center gap-1.5 text-xs font-bold text-primaria">
            <BookOpen class="h-4 w-4" aria-hidden="true" />
            {{ t.helpdesk.sugestoes.titulo }}
          </p>
          <p class="mt-0.5 text-xs text-texto-secundario">{{ t.helpdesk.sugestoes.subtitulo }}</p>
          <ul class="mt-2 space-y-1">
            <li v-for="s in sugestoes" :key="s.id" class="text-xs">
              <RouterLink :to="`/base-conhecimento/${s.id}`" class="font-semibold text-primaria hover:underline">
                {{ s.titulo }}
              </RouterLink>
            </li>
          </ul>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <CampoSelecao
            v-model="impacto"
            :rotulo="t.helpdesk.campos.impacto"
            :opcoes="[
              { valor: NivelImpactoUrgencia.BAIXO, rotulo: 'Baixo' },
              { valor: NivelImpactoUrgencia.MEDIO, rotulo: 'Médio' },
              { valor: NivelImpactoUrgencia.ALTO, rotulo: 'Alto' },
              { valor: NivelImpactoUrgencia.CRITICO, rotulo: 'Crítico' },
            ]"
          />
          <CampoSelecao
            v-model="urgencia"
            :rotulo="t.helpdesk.campos.urgencia"
            :opcoes="[
              { valor: NivelImpactoUrgencia.BAIXO, rotulo: 'Baixo' },
              { valor: NivelImpactoUrgencia.MEDIO, rotulo: 'Médio' },
              { valor: NivelImpactoUrgencia.ALTO, rotulo: 'Alto' },
              { valor: NivelImpactoUrgencia.CRITICO, rotulo: 'Crítico' },
            ]"
          />
        </div>

        <CampoAreaTexto v-model="descricao" :rotulo="t.helpdesk.campos.descricao" obrigatorio :linhas="4" />

        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalChamadoAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.enviar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
