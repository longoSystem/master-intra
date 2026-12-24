<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { Mail, Phone, SlidersHorizontal, Users } from 'lucide-vue-next';
import type { ColaboradorContatoDto, EscopoContatos, PaginacaoMeta } from '@master-intra/contratos';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ControleSegmentado from '@/componentes/base/ControleSegmentado.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { listarColaboradores } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import IndiceAlfabetico from '@/visoes/contatos/IndiceAlfabetico.vue';
import MenuContatos from '@/visoes/contatos/MenuContatos.vue';
import PainelColaborador from '@/visoes/contatos/PainelColaborador.vue';
import { formatarTelefone } from '@/visoes/contatos/regrasContato';

/** RF-CTT-01..05: guia de colaboradores com índice alfabético, filtros rápidos/avançados e painel lateral. */
const t = useMensagens();
const tc = t.contatos;
const estrutura = useOpcoesEstrutura();

const escopo = ref<EscopoContatos>('TODOS');
const letra = ref<string | null>(null);
const palavraChave = ref('');
const avancado = ref(false);
const nome = ref('');
const email = ref('');
const cargoId = ref<number | null>(null);
const departamentoId = ref<number | null>(null);
const unidadeId = ref<number | null>(null);

const itens = shallowRef<ColaboradorContatoDto[]>([]);
const letras = ref<string[] | null>(null);
const paginacao = ref<PaginacaoMeta | null>(null);
const pagina = ref(1);
const carregando = ref(false);
const erro = ref<string | null>(null);
const selecionado = ref<number | null>(null);

const opcoesEscopo = (['MEU_DEPARTAMENTO', 'MINHA_UNIDADE', 'TODOS'] as const).map((valor) => ({ valor, rotulo: tc.escopos[valor] }));
const temProxima = computed(() => (paginacao.value ? pagina.value * paginacao.value.por_pagina < paginacao.value.total : false));

let sequencia = 0;
async function carregar(): Promise<void> {
  const atual = ++sequencia;
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarColaboradores({
      pagina: pagina.value,
      escopo: escopo.value,
      letra: letra.value,
      palavraChave: palavraChave.value,
      nome: nome.value,
      email: email.value,
      cargoId: cargoId.value,
      departamentoId: departamentoId.value,
      unidadeId: unidadeId.value,
    });
    if (atual !== sequencia) return;
    itens.value = r.itens;
    letras.value = r.letras;
    paginacao.value = r.paginacao;
  } catch (e) {
    if (atual === sequencia) erro.value = extrairErro(e).mensagem;
  } finally {
    if (atual === sequencia) carregando.value = false;
  }
}

function reiniciar(): void {
  pagina.value = 1;
  void carregar();
}

function irPara(p: number): void {
  pagina.value = p;
  void carregar();
}

function limpar(): void {
  palavraChave.value = '';
  nome.value = '';
  email.value = '';
  cargoId.value = null;
  departamentoId.value = null;
  unidadeId.value = null;
  letra.value = null;
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch([palavraChave, nome, email], () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(reiniciar, 350);
});
watch([escopo, letra, cargoId, departamentoId, unidadeId], reiniciar);

onMounted(() => {
  void carregar();
  void estrutura.carregar().catch(() => undefined);
});
</script>

<template>
  <LayoutModulo :titulo="tc.titulo" :subtitulo="tc.subtitulo" :migalhas="[{ rotulo: tc.titulo }]">
    <template #menu><MenuContatos /></template>

    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <ControleSegmentado v-model="escopo" :opcoes="opcoesEscopo" :rotulo="tc.escopo" />
        <div class="flex w-full items-end gap-2 sm:w-auto">
          <CampoTexto v-model="palavraChave" :rotulo="tc.buscaRapida" rotulo-oculto tipo="search" :placeholder="tc.buscaRapida" :maxlength="100" class="flex-1 sm:w-72" />
          <BotaoBase variante="secundario" :icone="SlidersHorizontal" :aria-expanded="avancado" aria-controls="filtros-avancados" @click="avancado = !avancado">
            {{ tc.filtrosAvancados }}
          </BotaoBase>
        </div>
      </div>

      <section v-show="avancado" id="filtros-avancados" class="superficie grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3" :aria-label="tc.filtrosAvancados">
        <CampoTexto v-model="nome" :rotulo="tc.filtros.nome" :maxlength="100" />
        <CampoTexto v-model="email" :rotulo="tc.filtros.email" tipo="email" :maxlength="100" />
        <CampoSelecao v-model="cargoId" :rotulo="tc.filtros.cargo" :opcoes="estrutura.cargos.value" :placeholder="t.comum.selecione" />
        <CampoSelecao v-model="departamentoId" :rotulo="tc.filtros.departamento" :opcoes="estrutura.departamentos.value" :placeholder="t.comum.selecione" />
        <CampoSelecao v-model="unidadeId" :rotulo="tc.filtros.unidade" :opcoes="estrutura.unidades.value" :placeholder="t.comum.selecione" />
        <div class="flex items-end">
          <BotaoBase variante="fantasma" @click="limpar">{{ tc.limparFiltros }}</BotaoBase>
        </div>
      </section>

      <IndiceAlfabetico v-model="letra" :disponiveis="letras" />

      <p v-if="paginacao" class="numeros text-sm text-texto-secundario" aria-live="polite">{{ tc.registros(paginacao.total) }}</p>

      <EstadoCarregando v-if="carregando && !itens.length" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="!itens.length" :icone="Users" :titulo="tc.vazio" :texto="tc.vazioTexto" />
      <ul v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" :aria-busy="carregando">
        <li v-for="c in itens" :key="c.id" class="superficie flex flex-col gap-3 p-4">
          <button
            type="button"
            class="flex items-center gap-3 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            :aria-haspopup="'dialog'"
            @click="selecionado = c.id"
          >
            <Avatar :nome="c.nome" />
            <span class="min-w-0">
              <span class="block truncate font-semibold text-texto">{{ c.nome }}</span>
              <span class="block truncate text-sm text-texto-secundario">{{ [c.cargo?.nome, c.departamento?.nome].filter(Boolean).join(' · ') }}</span>
              <span v-if="c.unidade" class="block truncate text-xs text-texto-apagado">{{ c.unidade.nome }}</span>
            </span>
          </button>
          <div class="flex flex-col gap-1 text-sm">
            <a v-if="c.email" :href="`mailto:${c.email}`" class="inline-flex min-w-0 items-center gap-2 text-texto-secundario hover:text-primaria">
              <Mail class="size-4 shrink-0" aria-hidden="true" /><span class="truncate">{{ c.email }}</span>
            </a>
            <span v-if="c.telefone || c.ramal" class="numeros inline-flex items-center gap-2 text-texto-secundario">
              <Phone class="size-4 shrink-0" aria-hidden="true" />{{ [formatarTelefone(c.telefone), c.ramal ? `${tc.painel.ramal} ${c.ramal}` : ''].filter(Boolean).join(' · ') }}
            </span>
          </div>
        </li>
      </ul>

      <div v-if="paginacao && paginacao.total > paginacao.por_pagina" class="flex justify-center gap-2">
        <BotaoBase variante="secundario" tamanho="sm" :desabilitado="pagina <= 1" @click="irPara(pagina - 1)">{{ t.comum.anterior }}</BotaoBase>
        <BotaoBase variante="secundario" tamanho="sm" :desabilitado="!temProxima" @click="irPara(pagina + 1)">{{ t.comum.proxima }}</BotaoBase>
      </div>
    </div>

    <PainelColaborador :colaborador-id="selecionado" @fechar="selecionado = null" />
  </LayoutModulo>
</template>
