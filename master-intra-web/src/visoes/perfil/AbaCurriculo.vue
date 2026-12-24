<script setup lang="ts">
import { computed, ref } from 'vue';
import { FileText, Paperclip, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import { TipoItemCurriculo, type DadosItemCurriculo, type ItemCurriculoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import ModalItemCurriculo from '@/visoes/perfil/ModalItemCurriculo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { excluirItemCurriculo } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil } from '@/utils/formatacao';

interface ResumoItem {
  readonly titulo: string;
  readonly subtitulo: string | null;
  readonly periodo: string | null;
  readonly descricao: string | null;
  readonly certificado: boolean;
}

/** RF-PER-10/11: currículo em 5 tipos; colegas veem só se a privacidade permitir (`null`). */
const props = withDefaults(defineProps<{ itens: readonly ItemCurriculoDto[] | null; proprio?: boolean }>(), { proprio: false });
const emit = defineEmits<{ recarregar: [] }>();
const t = useMensagens();
const toast = useToastStore();
const tc = t.perfil.curriculo;

const tipoAberto = ref<TipoItemCurriculo | null>(null);
const itemEditado = ref<ItemCurriculoDto | null>(null);
const itemExcluido = ref<ItemCurriculoDto | null>(null);
const excluindo = ref(false);

const grupos = computed(() =>
  Object.values(TipoItemCurriculo).map((tipo) => ({
    tipo,
    titulo: tc.tipos[tipo],
    itens: (props.itens ?? []).filter((i) => i.tipo === tipo).sort((a, b) => a.ordem - b.ordem),
  })),
);
const vazio = computed(() => (props.itens ?? []).length === 0);
const gruposVisiveis = computed(() => (props.proprio ? grupos.value : grupos.value.filter((g) => g.itens.length > 0)));

function periodo(inicio: string | null | undefined, fim: string | null | undefined, emAndamento = false): string | null {
  if (!inicio && !fim) return null;
  const a = inicio ? formatarDataCivil(inicio) : '';
  const b = fim ? formatarDataCivil(fim) : emAndamento || inicio ? tc.atual : '';
  return [a, b].filter(Boolean).join(' a ');
}

function resumir(d: DadosItemCurriculo): ResumoItem {
  switch (d.tipo) {
    case 'FORMACAO':
      return {
        titulo: d.curso,
        subtitulo: [tc.escolaridades[d.escolaridade], d.instituicao, d.localidade].filter(Boolean).join(' · '),
        periodo: d.em_andamento ? tc.emAndamento : d.ano_conclusao ? String(d.ano_conclusao) : null,
        descricao: null,
        certificado: false,
      };
    case 'EXPERIENCIA':
      return { titulo: d.cargo, subtitulo: d.empresa, periodo: periodo(d.admissao, d.saida, true), descricao: d.descricao ?? null, certificado: false };
    case 'CURSO_PALESTRA':
      return {
        titulo: d.nome,
        subtitulo: [d.instituicao, d.carga_horaria ? tc.horas(d.carga_horaria) : null].filter(Boolean).join(' · ') || null,
        periodo: formatarDataCivil(d.data),
        descricao: null,
        certificado: Boolean(d.certificado_anexo_id),
      };
    case 'PROJETO':
      return { titulo: d.nome, subtitulo: null, periodo: periodo(d.inicio, d.fim), descricao: d.descricao ?? null, certificado: false };
    case 'INFO_ADICIONAL':
      return { titulo: d.texto, subtitulo: null, periodo: null, descricao: null, certificado: false };
  }
}

function acoes(item: ItemCurriculoDto): AcaoMenu[] {
  return [
    { rotulo: tc.editarItem, icone: Pencil, executar: () => abrir(item.tipo, item) },
    { rotulo: tc.excluirItem, icone: Trash2, perigo: true, executar: () => (itemExcluido.value = item) },
  ];
}

function abrir(tipo: TipoItemCurriculo, item: ItemCurriculoDto | null = null): void {
  itemEditado.value = item;
  tipoAberto.value = tipo;
}

function proximaOrdem(tipo: TipoItemCurriculo): number {
  const lista = (props.itens ?? []).filter((i) => i.tipo === tipo);
  return lista.length ? Math.min(999, Math.max(...lista.map((i) => i.ordem)) + 1) : 0;
}

function aoSalvar(): void {
  tipoAberto.value = null;
  emit('recarregar');
}

async function confirmarExclusao(): Promise<void> {
  if (!itemExcluido.value) return;
  excluindo.value = true;
  try {
    await excluirItemCurriculo(itemExcluido.value.id);
    toast.sucesso(tc.excluido);
    itemExcluido.value = null;
    emit('recarregar');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}
</script>

<template>
  <EstadoVazio v-if="itens === null" :icone="FileText" :titulo="tc.indisponivel" />
  <EstadoVazio v-else-if="vazio && !proprio" :icone="FileText" :titulo="tc.vazio" />
  <div v-else class="grid gap-5">
    <section v-for="grupo in gruposVisiveis" :key="grupo.tipo" class="superficie p-4 sm:p-5" :aria-labelledby="`cv-${grupo.tipo}`">
      <header class="mb-3 flex items-center justify-between gap-3">
        <h2 :id="`cv-${grupo.tipo}`" class="text-base font-semibold text-texto">{{ grupo.titulo }}</h2>
        <BotaoBase v-if="proprio" variante="fantasma" tamanho="sm" :icone="Plus" @click="abrir(grupo.tipo)">
          <span class="sr-only">{{ tc.adicionarEm(grupo.titulo) }}</span>
          <span aria-hidden="true">{{ t.comum.adicionar }}</span>
        </BotaoBase>
      </header>
      <p v-if="grupo.itens.length === 0" class="text-sm text-texto-apagado">{{ tc.vazioTipo }}</p>
      <ul v-else class="divide-y divide-borda">
        <li v-for="item in grupo.itens" :key="item.id" class="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <div class="min-w-0 flex-1">
            <p class="break-words text-sm font-medium text-texto" :class="{ 'whitespace-pre-line font-normal': item.tipo === 'INFO_ADICIONAL' }">{{ resumir(item.dados).titulo }}</p>
            <p v-if="resumir(item.dados).subtitulo" class="text-sm text-texto-secundario">{{ resumir(item.dados).subtitulo }}</p>
            <p v-if="resumir(item.dados).periodo" class="numeros text-xs text-texto-apagado">{{ resumir(item.dados).periodo }}</p>
            <p v-if="resumir(item.dados).descricao" class="mt-1 whitespace-pre-line text-sm text-texto-secundario">{{ resumir(item.dados).descricao }}</p>
            <p v-if="resumir(item.dados).certificado" class="mt-1 flex items-center gap-1 text-xs text-texto-secundario">
              <Paperclip class="h-3.5 w-3.5" aria-hidden="true" />{{ tc.comCertificado }}
            </p>
          </div>
          <MenuAcoes v-if="proprio" :rotulo="`${tc.editarItem}: ${resumir(item.dados).titulo}`" :acoes="acoes(item)" />
        </li>
      </ul>
    </section>

    <ModalItemCurriculo
      v-if="proprio"
      :aberto="tipoAberto !== null"
      :tipo="tipoAberto ?? 'FORMACAO'"
      :item="itemEditado"
      :proxima-ordem="tipoAberto ? proximaOrdem(tipoAberto) : 0"
      @fechar="tipoAberto = null"
      @salvo="aoSalvar"
    />
    <ConfirmacaoExclusao
      :aberto="itemExcluido !== null"
      :titulo="tc.excluirTitulo"
      :texto="tc.excluirTexto"
      :carregando="excluindo"
      @fechar="itemExcluido = null"
      @confirmar="confirmarExclusao"
    />
  </div>
</template>
