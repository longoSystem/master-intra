<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Edit3, Layers, Plus, Trash2, Workflow } from 'lucide-vue-next';
import {
  EscopoContatos,
  SensibilidadeFluxo,
  Visibilidade,
  type AreaFluxoDto,
  type FluxoGestaoDto,
  type RegraVisibilidade,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarColaboradores } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import {
  excluirAreaFluxo,
  excluirFluxoGestao,
  listarAreasFluxo,
  listarFluxosGestao,
  salvarAreaFluxo,
  salvarFluxoGestao,
} from '@/servicos/requisicoes';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';

const router = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const areas = ref<AreaFluxoDto[]>([]);
const fluxos = ref<FluxoGestaoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const modalArea = ref(false);
const areaEditandoId = ref<number | null>(null);
const areaNome = ref('');
const areaDescricao = ref('');
const areaOrdem = ref<number | null>(0);
const salvandoArea = ref(false);

const modalFluxo = ref(false);
const fluxoEditandoId = ref<number | null>(null);
const fluxoAreaId = ref('');
const fluxoGestor = ref<PessoaEncontrada | null>(null);
const fluxoNome = ref('');
const fluxoDescricao = ref('');
const fluxoSensibilidade = ref<SensibilidadeFluxo>(SensibilidadeFluxo.NENHUMA);
const fluxoPermiteAnexos = ref(true);
const fluxoAtivo = ref(true);
const fluxoRegra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvandoFluxo = ref(false);

const alvoExclusao = ref<{ tipo: 'area' | 'fluxo'; id: number; nome: string } | null>(null);
const excluindo = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [a, f] = await Promise.all([listarAreasFluxo(), listarFluxosGestao()]);
    areas.value = a;
    fluxos.value = f;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function abrirModalArea(area?: AreaFluxoDto): void {
  areaEditandoId.value = area?.id ?? null;
  areaNome.value = area?.nome ?? '';
  areaDescricao.value = area?.descricao ?? '';
  areaOrdem.value = area?.ordem ?? 0;
  modalArea.value = true;
}

async function salvarArea(): Promise<void> {
  if (!areaNome.value.trim()) return;
  salvandoArea.value = true;
  try {
    await salvarAreaFluxo(areaEditandoId.value, {
      nome: areaNome.value.trim(),
      descricao: areaDescricao.value.trim() || null,
      icone: 'pasta',
      ordem: areaOrdem.value ?? 0,
    });
    modalArea.value = false;
    toast.mostrar('Área salva.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvandoArea.value = false;
  }
}

function abrirModalFluxo(fluxo?: FluxoGestaoDto): void {
  fluxoEditandoId.value = fluxo?.id ?? null;
  fluxoAreaId.value = fluxo ? String(fluxo.area.id) : String(areas.value[0]?.id ?? '');
  fluxoGestor.value = fluxo ? { id: fluxo.gestor.id, nome: fluxo.gestor.nome } : null;
  fluxoNome.value = fluxo?.nome ?? '';
  fluxoDescricao.value = fluxo?.descricao ?? '';
  fluxoSensibilidade.value = fluxo?.sensibilidade ?? SensibilidadeFluxo.NENHUMA;
  fluxoPermiteAnexos.value = fluxo?.permite_anexos ?? true;
  fluxoAtivo.value = fluxo?.ativo ?? true;
  fluxoRegra.value = fluxo?.regra ?? { visibilidade: Visibilidade.PUBLICO, criterios: [] };
  modalFluxo.value = true;
}

async function salvarFluxo(): Promise<void> {
  if (!fluxoAreaId.value || !fluxoGestor.value || !fluxoNome.value.trim()) return;
  salvandoFluxo.value = true;
  try {
    const salvo = await salvarFluxoGestao(fluxoEditandoId.value, {
      area_id: Number(fluxoAreaId.value),
      gestor_id: fluxoGestor.value.id,
      nome: fluxoNome.value.trim(),
      descricao: fluxoDescricao.value.trim() || null,
      sensibilidade: fluxoSensibilidade.value,
      permite_anexos: fluxoPermiteAnexos.value,
      ativo: fluxoAtivo.value,
      regra: fluxoRegra.value,
    });
    modalFluxo.value = false;
    toast.mostrar('Fluxo salvo.', 'sucesso');
    await carregar();
    if (fluxoEditandoId.value === null) {
      await router.push(`/requisicoes/construtor/${salvo.id}`);
    }
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvandoFluxo.value = false;
  }
}

async function confirmarExclusao(): Promise<void> {
  if (!alvoExclusao.value) return;
  excluindo.value = true;
  try {
    if (alvoExclusao.value.tipo === 'area') await excluirAreaFluxo(alvoExclusao.value.id);
    else await excluirFluxoGestao(alvoExclusao.value.id);
    alvoExclusao.value = null;
    toast.mostrar('Registro excluído.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    excluindo.value = false;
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
    :titulo="tr.configuracoes"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: tr.configuracoes },
    ]"
  >
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />

    <div v-else class="space-y-8">
      <section class="rounded-xl border border-borda bg-superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 text-base font-semibold text-texto">
            <Layers class="h-4 w-4 text-primaria" aria-hidden="true" />
            Áreas de fluxo
          </h2>
          <BotaoBase v-if="auth.pode('REQ', 'GERENCIAR')" variante="secundario" :icone="Plus" @click="abrirModalArea()">
            Nova área
          </BotaoBase>
        </div>
        <ul class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="area in areas" :key="area.id" class="flex items-start justify-between gap-2 rounded-lg border border-borda bg-canvas p-3">
            <div>
              <p class="font-medium text-texto">{{ area.nome }}</p>
              <p v-if="area.descricao" class="mt-0.5 text-xs text-texto-secundario">{{ area.descricao }}</p>
            </div>
            <div v-if="auth.pode('REQ', 'GERENCIAR')" class="flex gap-1">
              <button type="button" class="rounded p-1.5 text-texto-apagado hover:text-primaria" :aria-label="`Editar ${area.nome}`" @click="abrirModalArea(area)">
                <Edit3 class="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" class="rounded p-1.5 text-texto-apagado hover:text-perigo" :aria-label="`Excluir ${area.nome}`" @click="alvoExclusao = { tipo: 'area', id: area.id, nome: area.nome }">
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-xl border border-borda bg-superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="flex items-center gap-2 text-base font-semibold text-texto">
            <Workflow class="h-4 w-4 text-primaria" aria-hidden="true" />
            Fluxos de trabalho
          </h2>
          <BotaoBase v-if="auth.pode('REQ', 'GERENCIAR')" :icone="Plus" @click="abrirModalFluxo()">
            Novo fluxo
          </BotaoBase>
        </div>
        <ul class="mt-4 space-y-3">
          <li v-for="f in fluxos" :key="f.id" class="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-borda bg-canvas p-4">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-texto">{{ f.nome }}</span>
                <span class="text-xs text-texto-secundario">· {{ f.area.nome }}</span>
                <span v-if="!f.ativo" class="text-xs font-medium text-perigo">Inativo</span>
              </div>
              <p class="text-xs text-texto-secundario">
                Gestor: {{ f.gestor.nome }} ·
                Publicada: {{ f.versao_publicada ? `v${f.versao_publicada.numero}` : 'Nenhuma' }} ·
                Rascunho: {{ f.rascunho ? `v${f.rascunho.numero}` : 'Nenhum' }}
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <BotaoBase variante="primario" @click="router.push(`/requisicoes/construtor/${f.id}`)">
                {{ tr.construtor.titulo }}
              </BotaoBase>
              <BotaoBase v-if="auth.pode('REQ', 'GERENCIAR')" variante="secundario" :icone="Edit3" @click="abrirModalFluxo(f)">
                {{ t.comum.editar }}
              </BotaoBase>
              <BotaoBase v-if="auth.pode('REQ', 'GERENCIAR')" variante="perigo" :icone="Trash2" @click="alvoExclusao = { tipo: 'fluxo', id: f.id, nome: f.nome }">
                {{ t.comum.excluir }}
              </BotaoBase>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <ModalBase :aberto="modalArea" :titulo="areaEditandoId ? 'Editar área' : 'Nova área'" @fechar="modalArea = false">
      <form class="space-y-4" @submit.prevent="salvarArea">
        <CampoTexto v-model="areaNome" rotulo="Nome" obrigatorio />
        <CampoAreaTexto v-model="areaDescricao" rotulo="Descrição" />
        <CampoNumero v-model="areaOrdem" rotulo="Ordem" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalArea = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvandoArea" @click="salvarArea">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase :aberto="modalFluxo" :titulo="fluxoEditandoId ? 'Editar fluxo' : 'Novo fluxo'" largura="lg" @fechar="modalFluxo = false">
      <form class="space-y-4" @submit.prevent="salvarFluxo">
        <CampoSelecao
          v-model="fluxoAreaId"
          rotulo="Área"
          obrigatorio
          :opcoes="areas.map((a) => ({ valor: String(a.id), rotulo: a.nome }))"
        />
        <CampoTexto v-model="fluxoNome" rotulo="Nome do fluxo" obrigatorio />
        <CampoAreaTexto v-model="fluxoDescricao" rotulo="Descrição" />
        <BuscaPessoa v-model="fluxoGestor" rotulo="Gestor do fluxo" :buscar="buscarPessoas" obrigatorio />
        <CampoSelecao
          v-model="fluxoSensibilidade"
          rotulo="Sensibilidade dos dados"
          :opcoes="[
            { valor: SensibilidadeFluxo.NENHUMA, rotulo: 'Padrão' },
            { valor: SensibilidadeFluxo.SAUDE, rotulo: 'Dados de saúde (restrito)' },
            { valor: SensibilidadeFluxo.DESLIGAMENTO, rotulo: 'Desligamento (restrito)' },
          ]"
        />
        <div class="flex flex-wrap gap-4">
          <CaixaSelecao v-model="fluxoPermiteAnexos" rotulo="Permitir anexos" />
          <CaixaSelecao v-model="fluxoAtivo" rotulo="Fluxo ativo" />
        </div>
        <SeletorVisibilidade v-model="fluxoRegra" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalFluxo = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvandoFluxo" @click="salvarFluxo">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>

    <ConfirmacaoExclusao
      :aberto="alvoExclusao !== null"
      :texto="alvoExclusao ? `Deseja excluir ${alvoExclusao.nome}?` : undefined"
      :carregando="excluindo"
      @fechar="alvoExclusao = null"
      @confirmar="confirmarExclusao"
    />
  </LayoutModulo>
</template>
