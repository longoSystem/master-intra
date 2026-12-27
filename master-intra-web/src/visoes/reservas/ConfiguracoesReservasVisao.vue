<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Edit3, Layers, Plus, Trash2 } from 'lucide-vue-next';
import { EscopoContatos, type RecursoDto, type TipoRecursoDto } from '@master-intra/contratos';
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
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { converterHoraParaMinutos, formatarMinutosHora } from '@/composables/useReservas';
import { listarColaboradores } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import {
  excluirRecurso,
  excluirTipoRecurso,
  listarRecursos,
  listarTiposRecurso,
  salvarRecurso,
  salvarTipoRecurso,
} from '@/servicos/reservas';
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();
const t = useMensagens();
const tr = t.reservas;
const { unidades, carregar: carregarEstrutura } = useOpcoesEstrutura();

const tipos = ref<TipoRecursoDto[]>([]);
const recursos = ref<RecursoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const modalTipo = ref(false);
const tipoId = ref<number | null>(null);
const tipoNome = ref('');
const tipoOrdem = ref<number | null>(0);
const tipoControlaRetirada = ref(false);
const salvandoTipo = ref(false);

const modalRecurso = ref(false);
const recursoId = ref<number | null>(null);
const recTipoId = ref('');
const recUnidadeId = ref('');
const recNome = ref('');
const recDescricao = ref('');
const recRegras = ref('');
const recAbertura = ref('08:00');
const recFechamento = ref('18:00');
const recIntervalo = ref<number | null>(30);
const recDias = ref<number[]>([1, 2, 3, 4, 5]);
const recAtivo = ref(true);
const recResponsaveis = ref<PessoaEncontrada[]>([]);
const pessoaBusca = ref<PessoaEncontrada | null>(null);
const salvandoRecurso = ref(false);

const alvoExclusao = ref<{ tipo: 'tipo' | 'recurso'; id: number; nome: string } | null>(null);
const excluindo = ref(false);

const nomesDias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [tps, recs] = await Promise.all([
      listarTiposRecurso(),
      listarRecursos({ pagina: 1, por_pagina: 100, incluir_inativos: true }),
      carregarEstrutura(),
    ]);
    tipos.value = tps;
    recursos.value = recs.itens;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function abrirModalTipo(tp?: TipoRecursoDto): void {
  tipoId.value = tp?.id ?? null;
  tipoNome.value = tp?.nome ?? '';
  tipoOrdem.value = tp?.ordem ?? 0;
  tipoControlaRetirada.value = tp?.controla_retirada ?? false;
  modalTipo.value = true;
}

async function salvarTipo(): Promise<void> {
  if (!tipoNome.value.trim()) return;
  salvandoTipo.value = true;
  try {
    await salvarTipoRecurso(tipoId.value, {
      nome: tipoNome.value.trim(),
      icone: 'layers',
      ordem: tipoOrdem.value ?? 0,
      controla_retirada: tipoControlaRetirada.value,
    });
    modalTipo.value = false;
    toast.mostrar('Tipo salvo.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvandoTipo.value = false;
  }
}

function abrirModalRecurso(rec?: RecursoDto): void {
  recursoId.value = rec?.id ?? null;
  recTipoId.value = rec ? String(rec.tipo.id) : String(tipos.value[0]?.id ?? '');
  recUnidadeId.value = rec?.unidade ? String(rec.unidade.id) : '';
  recNome.value = rec?.nome ?? '';
  recDescricao.value = rec?.descricao ?? '';
  recRegras.value = rec?.regras_uso ?? '';
  recAbertura.value = rec ? formatarMinutosHora(rec.abertura_minutos) : '08:00';
  recFechamento.value = rec ? formatarMinutosHora(rec.fechamento_minutos) : '18:00';
  recIntervalo.value = rec?.intervalo_minutos ?? 30;
  recDias.value = rec ? [...rec.dias_semana] : [1, 2, 3, 4, 5];
  recAtivo.value = rec?.ativo ?? true;
  recResponsaveis.value = rec ? rec.responsaveis.map((r) => ({ id: r.id, nome: r.nome })) : [];
  pessoaBusca.value = null;
  modalRecurso.value = true;
}

function alternarDia(dia: number): void {
  recDias.value = recDias.value.includes(dia) ? recDias.value.filter((d) => d !== dia) : [...recDias.value, dia].sort();
}

function adicionarResponsavel(pessoa: PessoaEncontrada | null): void {
  if (!pessoa) return;
  if (!recResponsaveis.value.some((r) => r.id === pessoa.id)) {
    recResponsaveis.value = [...recResponsaveis.value, pessoa];
  }
  pessoaBusca.value = null;
}

async function salvarRec(): Promise<void> {
  const abertura = converterHoraParaMinutos(recAbertura.value);
  const fechamento = converterHoraParaMinutos(recFechamento.value);
  if (!recTipoId.value || !recNome.value.trim() || abertura === null || fechamento === null || recDias.value.length === 0) {
    toast.mostrar('Preencha os campos obrigatórios do recurso.', 'info');
    return;
  }
  salvandoRecurso.value = true;
  try {
    await salvarRecurso(recursoId.value, {
      tipo_id: Number(recTipoId.value),
      unidade_id: recUnidadeId.value ? Number(recUnidadeId.value) : null,
      nome: recNome.value.trim(),
      descricao: recDescricao.value.trim() || null,
      regras_uso: recRegras.value.trim() || null,
      abertura_minutos: abertura,
      fechamento_minutos: fechamento,
      intervalo_minutos: recIntervalo.value ?? 30,
      dias_semana: recDias.value,
      antecedencia_minima_minutos: 0,
      antecedencia_maxima_dias: null,
      ativo: recAtivo.value,
      responsaveis_ids: recResponsaveis.value.map((r) => r.id),
    });
    modalRecurso.value = false;
    toast.mostrar('Recurso salvo.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvandoRecurso.value = false;
  }
}

async function confirmarExclusao(): Promise<void> {
  if (!alvoExclusao.value) return;
  excluindo.value = true;
  try {
    if (alvoExclusao.value.tipo === 'tipo') await excluirTipoRecurso(alvoExclusao.value.id);
    else await excluirRecurso(alvoExclusao.value.id);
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
      { rotulo: tr.titulo, para: '/reservas' },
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
            Tipos de recurso
          </h2>
          <BotaoBase variante="secundario" :icone="Plus" @click="abrirModalTipo()">Novo tipo</BotaoBase>
        </div>
        <ul class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li v-for="tp in tipos" :key="tp.id" class="flex items-center justify-between rounded-lg border border-borda bg-canvas p-3">
            <div>
              <p class="font-medium text-texto">{{ tp.nome }}</p>
              <p class="text-xs text-texto-secundario">{{ tp.controla_retirada ? 'Controla retirada/devolução' : 'Uso direto' }}</p>
            </div>
            <div class="flex gap-1">
              <button type="button" class="rounded p-1.5 text-texto-apagado hover:text-primaria" :aria-label="`Editar ${tp.nome}`" @click="abrirModalTipo(tp)">
                <Edit3 class="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" class="rounded p-1.5 text-texto-apagado hover:text-perigo" :aria-label="`Excluir ${tp.nome}`" @click="alvoExclusao = { tipo: 'tipo', id: tp.id, nome: tp.nome }">
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ul>
      </section>

      <section class="rounded-xl border border-borda bg-superficie p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold text-texto">Recursos cadastrados</h2>
          <BotaoBase :icone="Plus" @click="abrirModalRecurso()">Novo recurso</BotaoBase>
        </div>
        <ul class="mt-4 space-y-3">
          <li v-for="r in recursos" :key="r.id" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-borda bg-canvas p-4">
            <div>
              <p class="font-semibold text-texto">{{ r.nome }} <span class="text-xs font-normal text-texto-secundario">· {{ r.tipo.nome }}</span></p>
              <p class="numeros text-xs text-texto-secundario">
                {{ formatarMinutosHora(r.abertura_minutos) }}–{{ formatarMinutosHora(r.fechamento_minutos) }} · blocos de {{ r.intervalo_minutos }} min
              </p>
            </div>
            <div class="flex gap-2">
              <BotaoBase variante="secundario" :icone="Edit3" @click="abrirModalRecurso(r)">{{ t.comum.editar }}</BotaoBase>
              <BotaoBase variante="perigo" :icone="Trash2" @click="alvoExclusao = { tipo: 'recurso', id: r.id, nome: r.nome }">{{ t.comum.excluir }}</BotaoBase>
            </div>
          </li>
        </ul>
      </section>
    </div>

    <ModalBase :aberto="modalTipo" :titulo="tipoId ? 'Editar tipo' : 'Novo tipo'" @fechar="modalTipo = false">
      <div class="space-y-4">
        <CampoTexto v-model="tipoNome" rotulo="Nome" obrigatorio />
        <CampoNumero v-model="tipoOrdem" rotulo="Ordem" />
        <CaixaSelecao v-model="tipoControlaRetirada" rotulo="Exigir registro de retirada e devolução" />
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalTipo = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvandoTipo" @click="salvarTipo">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>

    <ModalBase :aberto="modalRecurso" :titulo="recursoId ? 'Editar recurso' : 'Novo recurso'" largura="lg" @fechar="modalRecurso = false">
      <div class="space-y-4">
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoSelecao v-model="recTipoId" rotulo="Tipo" obrigatorio :opcoes="tipos.map((tp) => ({ valor: String(tp.id), rotulo: tp.nome }))" />
          <CampoSelecao v-model="recUnidadeId" rotulo="Unidade" placeholder="Todas" :opcoes="unidades.map((u) => ({ valor: String(u.valor), rotulo: u.rotulo }))" />
        </div>
        <CampoTexto v-model="recNome" rotulo="Nome do recurso" obrigatorio />
        <CampoAreaTexto v-model="recDescricao" rotulo="Descrição" />
        <CampoAreaTexto v-model="recRegras" rotulo="Regras de uso" />
        <div class="grid gap-3 sm:grid-cols-3">
          <CampoTexto v-model="recAbertura" rotulo="Abertura (HH:mm)" obrigatorio />
          <CampoTexto v-model="recFechamento" rotulo="Fechamento (HH:mm)" obrigatorio />
          <CampoNumero v-model="recIntervalo" rotulo="Intervalo (min)" obrigatorio />
        </div>
        <fieldset class="space-y-2">
          <legend class="rotulo-campo">Dias da semana *</legend>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="(nomeDia, idx) in nomesDias"
              :key="idx"
              type="button"
              class="min-h-[38px] rounded-lg border px-3 text-xs font-medium"
              :class="recDias.includes(idx) ? 'border-primaria bg-primaria-suave text-primaria' : 'border-borda bg-superficie text-texto-secundario'"
              @click="alternarDia(idx)"
            >
              {{ nomeDia }}
            </button>
          </div>
        </fieldset>
        <div class="space-y-2">
          <BuscaPessoa v-model="pessoaBusca" rotulo="Responsáveis pela aprovação (vazio = automática)" :buscar="buscarPessoas" @update:model-value="adicionarResponsavel" />
          <div v-if="recResponsaveis.length" class="flex flex-wrap gap-1.5">
            <button
              v-for="resp in recResponsaveis"
              :key="resp.id"
              type="button"
              class="rounded-full bg-primaria-suave px-2.5 py-1 text-xs font-medium text-primaria"
              @click="recResponsaveis = recResponsaveis.filter((r) => r.id !== resp.id)"
            >
              {{ resp.nome }} ×
            </button>
          </div>
        </div>
        <CaixaSelecao v-model="recAtivo" rotulo="Recurso ativo" />
      </div>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modalRecurso = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvandoRecurso" @click="salvarRec">{{ t.comum.salvar }}</BotaoBase>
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
