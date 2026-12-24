<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { AlertTriangle, FileDown, Network, Undo2 } from 'lucide-vue-next';
import type { NoOrganogramaDto, OrganogramaDto } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import { useMensagens } from '@/composables/useMensagens';
import { buscarOrganograma, buscarPessoasOrganograma } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';
import { gerarPdfTexto, type LinhaPdf } from '@/utils/pdfSimples';

/** RF-PER-07..09: quadro navegável (superior → pessoa → equipe), busca, alerta sem superior e PDF. */
const props = defineProps<{ usuarioId: number }>();
const t = useMensagens();
const toast = useToastStore();

const atual = ref(props.usuarioId);
const quadro = ref<OrganogramaDto | null>(null);
const carregando = ref(false);
const erro = ref(false);
const busca = ref<PessoaEncontrada | null>(null);

const foraDoInicio = computed(() => atual.value !== props.usuarioId);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = false;
  try {
    quadro.value = await buscarOrganograma(atual.value);
  } catch {
    erro.value = true;
  } finally {
    carregando.value = false;
  }
}

async function pesquisar(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo }));
}

function navegar(id: number): void {
  atual.value = id;
}

function descricao(no: NoOrganogramaDto): string {
  return [no.cargo ?? t.perfil.semCargo, no.departamento].filter(Boolean).join(' · ');
}

function exportarPdf(): void {
  const q = quadro.value;
  if (!q) return;
  const linhas: LinhaPdf[] = [
    { texto: t.perfil.organograma.tituloPdf, tamanho: 16, negrito: true },
    { texto: t.perfil.organograma.geradoEm(formatarDataHora(new Date().toISOString())), tamanho: 9 },
    { texto: '' },
  ];
  if (q.superior) {
    linhas.push({ texto: t.perfil.organograma.superior, negrito: true });
    linhas.push({ texto: `${q.superior.nome} (${descricao(q.superior)})`, recuo: 1 });
  } else {
    linhas.push({ texto: t.perfil.organograma.alertaSemSuperior, tamanho: 9 });
  }
  linhas.push({ texto: '' }, { texto: t.perfil.organograma.pessoa, negrito: true }, { texto: `${q.pessoa.nome} (${descricao(q.pessoa)})`, recuo: 1 });
  linhas.push({ texto: '' }, { texto: `${t.perfil.organograma.subordinados}: ${t.perfil.organograma.totalEquipe(q.subordinados.length)}`, negrito: true });
  for (const s of q.subordinados) linhas.push({ texto: `${s.nome} (${descricao(s)})`, recuo: 1 });
  baixarArquivo(gerarPdfTexto(linhas, t.perfil.organograma.tituloPdf), `quadro-organizacional-${q.pessoa.id}.pdf`);
  toast.sucesso(t.perfil.organograma.pdfGerado);
}

watch(busca, (pessoa) => {
  if (pessoa) navegar(pessoa.id);
});
watch(
  () => props.usuarioId,
  (id) => (atual.value = id),
);
watch(atual, carregar);
onMounted(carregar);
</script>

<template>
  <div>
    <div class="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
      <div class="flex-1 sm:max-w-md">
        <BuscaPessoa v-model="busca" :rotulo="t.perfil.organograma.buscar" :ajuda="t.perfil.organograma.buscarAjuda" :buscar="pesquisar" />
      </div>
      <div class="flex gap-2">
        <BotaoBase v-if="foraDoInicio" variante="fantasma" :icone="Undo2" @click="busca = null; navegar(usuarioId)">{{ t.perfil.organograma.voltarParaMim }}</BotaoBase>
        <BotaoBase variante="secundario" :icone="FileDown" :desabilitado="!quadro" @click="exportarPdf">{{ t.perfil.organograma.exportarPdf }}</BotaoBase>
      </div>
    </div>

    <EstadoCarregando v-if="carregando" :linhas="5" />
    <EstadoErro v-else-if="erro" @tentar="carregar" />
    <div v-else-if="quadro" class="flex flex-col items-center gap-3">
      <div v-if="quadro.alerta_sem_superior" class="flex w-full max-w-xl items-start gap-2 rounded-xl bg-alerta-suave p-3 text-sm text-texto" role="status">
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-alerta" aria-hidden="true" />
        {{ t.perfil.organograma.alertaSemSuperior }}
      </div>

      <template v-if="quadro.superior">
        <p class="text-xs text-texto-apagado">{{ t.perfil.organograma.superior }}</p>
        <button type="button" class="no-quadro" :aria-label="t.perfil.organograma.verQuadro(quadro.superior.nome)" @click="navegar(quadro.superior.id)">
          <Avatar :nome="quadro.superior.nome" tamanho="sm" />
          <span class="min-w-0 text-left">
            <span class="block truncate text-sm font-medium text-texto">{{ quadro.superior.nome }}</span>
            <span class="block truncate text-xs text-texto-apagado">{{ descricao(quadro.superior) }}</span>
          </span>
        </button>
        <span class="h-5 w-px bg-borda" aria-hidden="true" />
      </template>

      <div class="flex w-full max-w-sm items-center gap-3 rounded-xl border-2 border-primaria bg-superficie p-3" aria-current="true">
        <Avatar :nome="quadro.pessoa.nome" />
        <div class="min-w-0">
          <RouterLink :to="`/perfil/${quadro.pessoa.id}`" class="block truncate text-sm font-semibold text-texto hover:underline">{{ quadro.pessoa.nome }}</RouterLink>
          <p class="truncate text-xs text-texto-apagado">{{ descricao(quadro.pessoa) }}</p>
          <p class="numeros text-xs text-texto-secundario">{{ t.perfil.organograma.totalEquipe(quadro.pessoa.subordinados_total) }}</p>
        </div>
      </div>

      <span class="h-5 w-px bg-borda" aria-hidden="true" />
      <h3 class="text-sm font-semibold text-texto">{{ t.perfil.organograma.subordinados }}</h3>
      <EstadoVazio v-if="quadro.subordinados.length === 0" compacto :icone="Network" :titulo="t.perfil.organograma.semSubordinados" />
      <ul v-else class="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="s in quadro.subordinados" :key="s.id">
          <button type="button" class="no-quadro w-full" :aria-label="t.perfil.organograma.verQuadro(s.nome)" @click="navegar(s.id)">
            <Avatar :nome="s.nome" tamanho="sm" />
            <span class="min-w-0 flex-1 text-left">
              <span class="block truncate text-sm font-medium text-texto">{{ s.nome }}</span>
              <span class="block truncate text-xs text-texto-apagado">{{ descricao(s) }}</span>
            </span>
            <span v-if="s.subordinados_total" class="numeros text-xs text-texto-secundario">{{ s.subordinados_total }}</span>
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.no-quadro {
  @apply flex min-h-[44px] max-w-sm items-center gap-3 rounded-xl border border-borda bg-superficie p-3 transition-colors duration-150 hover:border-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria;
}
</style>
