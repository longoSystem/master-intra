<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { BookUser, Download, Mail, Pencil, Phone, Trash2, Upload } from 'lucide-vue-next';
import type { ContatoExternoDto, FormatoExportacao, TipoContatoExterno } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { excluirContatoExterno, exportarContatos, listarContatosExternos } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import IndiceAlfabetico from '@/visoes/contatos/IndiceAlfabetico.vue';
import MenuContatos from '@/visoes/contatos/MenuContatos.vue';
import ModalImportarContatos from '@/visoes/contatos/ModalImportarContatos.vue';
import { formatarTelefone } from '@/visoes/contatos/regrasContato';

/** RF-CTT-06..09: agenda externa com filtro por tipo, busca, índice, importação e exportação. */
const t = useMensagens();
const tc = t.contatos;
const ta = tc.agenda;
const roteador = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const gerencia = auth.pode('CTT', 'GERENCIAR');

const tipo = ref<TipoContatoExterno | null>(null);
const busca = ref('');
const letra = ref<string | null>(null);
const excluindo = ref<ContatoExternoDto | null>(null);
const processando = ref(false);
const importando = ref(false);
const opcoesTipo = (['CLIENTE', 'FORNECEDOR', 'OUTROS'] as const).map((valor) => ({ valor, rotulo: ta.tipos[valor] }));

const lista = useListaPaginada<ContatoExternoDto>((pagina) =>
  listarContatosExternos({ pagina, tipo: tipo.value, letra: letra.value, busca: busca.value }),
);

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => void lista.reiniciar(), 350);
});
watch([tipo, letra], () => void lista.reiniciar(), { immediate: true });

async function excluir(): Promise<void> {
  const alvo = excluindo.value;
  if (!alvo) return;
  processando.value = true;
  try {
    await excluirContatoExterno(alvo.id);
    toast.sucesso(ta.excluido);
    excluindo.value = null;
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

async function exportar(formato: FormatoExportacao): Promise<void> {
  try {
    baixarArquivo(await exportarContatos(formato, tipo.value), `contatos.${formato}`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="ta.titulo"
    :subtitulo="tc.subtitulo"
    :migalhas="[{ rotulo: tc.titulo, para: '/contatos' }, { rotulo: ta.titulo }]"
    :pode-adicionar="gerencia"
    :rotulo-adicionar="ta.adicionar"
    @adicionar="roteador.push({ name: 'contato-externo-novo' })"
  >
    <template #menu><MenuContatos /></template>
    <template v-if="gerencia" #acoes>
      <div class="flex flex-wrap gap-2">
        <BotaoBase variante="secundario" tamanho="sm" :icone="Upload" @click="importando = true">{{ ta.importar }}</BotaoBase>
        <BotaoBase variante="secundario" tamanho="sm" :icone="Download" @click="exportar('xlsx')">{{ ta.exportar }} XLSX</BotaoBase>
        <BotaoBase variante="secundario" tamanho="sm" :icone="Download" @click="exportar('csv')">{{ ta.exportar }} CSV</BotaoBase>
      </div>
    </template>

    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-end gap-3">
        <CampoSelecao v-model="tipo" :rotulo="ta.tipo" :opcoes="opcoesTipo" :placeholder="ta.todos" class="w-full sm:w-56" />
        <CampoTexto v-model="busca" :rotulo="ta.buscar" rotulo-oculto tipo="search" :placeholder="ta.buscar" :maxlength="100" class="w-full sm:w-72" />
      </div>
      <IndiceAlfabetico v-model="letra" :disponiveis="null" />
      <p v-if="lista.paginacao.value" class="numeros text-sm text-texto-secundario" aria-live="polite">{{ tc.registros(lista.paginacao.value.total) }}</p>

      <EstadoCarregando v-if="lista.carregando.value && !lista.itens.value.length" :linhas="5" />
      <EstadoErro v-else-if="lista.erro.value" :mensagem="lista.erro.value" @tentar="lista.carregar" />
      <EstadoVazio v-else-if="!lista.itens.value.length" :icone="BookUser" :titulo="tc.vazio" :texto="tc.vazioTexto" />
      <ul v-else class="flex flex-col gap-3">
        <li v-for="c in lista.itens.value" :key="c.id" class="superficie flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2">
              <span class="font-semibold text-texto">{{ c.nome }}</span>
              <span class="rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-texto-secundario">{{ ta.tipos[c.tipo] }}</span>
            </p>
            <p v-if="c.organizacao || c.cargo" class="truncate text-sm text-texto-secundario">{{ [c.cargo, c.organizacao].filter(Boolean).join(' · ') }}</p>
            <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-texto-secundario">
              <a v-if="c.email" :href="`mailto:${c.email}`" class="inline-flex min-w-0 items-center gap-1.5 hover:text-primaria">
                <Mail class="size-4 shrink-0" aria-hidden="true" /><span class="truncate">{{ c.email }}</span>
              </a>
              <span v-if="c.telefone || c.celular" class="numeros inline-flex items-center gap-1.5">
                <Phone class="size-4 shrink-0" aria-hidden="true" />{{ [formatarTelefone(c.telefone), formatarTelefone(c.celular)].filter(Boolean).join(' · ') }}
              </span>
            </p>
          </div>
          <div v-if="gerencia" class="flex gap-1">
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Pencil" :aria-label="ta.editar(c.nome)" @click="roteador.push({ name: 'contato-externo-editar', params: { id: c.id } })" />
            <BotaoBase variante="fantasma" tamanho="sm" :icone="Trash2" :aria-label="ta.excluir(c.nome)" @click="excluindo = c" />
          </div>
        </li>
      </ul>

      <div v-if="lista.paginacao.value && lista.paginacao.value.total > lista.paginacao.value.por_pagina" class="flex justify-center gap-2">
        <BotaoBase variante="secundario" tamanho="sm" :desabilitado="lista.pagina.value <= 1" @click="lista.irPara(lista.pagina.value - 1)">{{ t.comum.anterior }}</BotaoBase>
        <BotaoBase
          variante="secundario"
          tamanho="sm"
          :desabilitado="lista.pagina.value * lista.paginacao.value.por_pagina >= lista.paginacao.value.total"
          @click="lista.irPara(lista.pagina.value + 1)"
        >
          {{ t.comum.proxima }}
        </BotaoBase>
      </div>
    </div>

    <ConfirmacaoExclusao :aberto="excluindo !== null" :carregando="processando" @fechar="excluindo = null" @confirmar="excluir" />
    <ModalImportarContatos :aberto="importando" @fechar="importando = false" @importado="lista.reiniciar()" />
  </LayoutModulo>
</template>
