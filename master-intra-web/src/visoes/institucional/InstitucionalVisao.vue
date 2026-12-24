<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Building2, ExternalLink, MapPin, Pencil, Plus, Trash2 } from 'lucide-vue-next';
import type { PaginaInstitucionalDto, SecaoInstitucional, UnidadeInstitucionalDto, VisaoInstitucionalDto } from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { useRecurso } from '@/composables/useRecurso';
import { extrairErro } from '@/servicos/erros';
import {
  baixarImagemEmpresa,
  baixarImagemPagina,
  buscarVisaoInstitucional,
  excluirPaginaInstitucional,
  listarPaginasInstitucionais,
  listarUnidadesInstitucionais,
} from '@/servicos/institucional';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { aplicarMascara, formatarData, formatarDataHora, mascarar } from '@/utils/formatacao';
import ImagemInstitucional from '@/visoes/institucional/ImagemInstitucional.vue';
import ModalDadosInstitucionais from '@/visoes/institucional/ModalDadosInstitucionais.vue';
import ModalPaginaInstitucional from '@/visoes/institucional/ModalPaginaInstitucional.vue';

/** RF-INS-01..04: Sobre, Missão/Visão/Valores, Fotos (paginadas) e Unidades; edição para INS GERENCIAR. */
type AbaInstitucional = 'sobre' | 'missao' | 'fotos' | 'unidades';
const ABAS: readonly AbaInstitucional[] = ['sobre', 'missao', 'fotos', 'unidades'];

const t = useMensagens();
const ti = t.institucional;
const rota = useRoute();
const roteador = useRouter();
const auth = useAuthStore();
const toast = useToastStore();
const podeEditar = computed(() => auth.pode('INS', 'GERENCIAR'));

const abas = computed(() => ABAS.map((valor) => ({ valor, rotulo: ti.abas[valor] })));
const abasRef = ref<{ idPainel: (v: string) => string } | null>(null);
const aba = ref<AbaInstitucional>(lerAba());

const visao = useRecurso<VisaoInstitucionalDto | null>(buscarVisaoInstitucional, null);
const unidades = useRecurso<UnidadeInstitucionalDto[]>(listarUnidadesInstitucionais, []);
const fotos = useListaPaginada<PaginaInstitucionalDto>((pagina) => listarPaginasInstitucionais('FOTOS', pagina));

const dadosAberto = ref(false);
const paginaModal = ref<{ secao: SecaoInstitucional; pagina: PaginaInstitucionalDto | null; titulo: string } | null>(null);
const fotoExcluir = ref<PaginaInstitucionalDto | null>(null);
const excluindo = ref(false);

const dados = computed(() => visao.dados.value?.dados ?? null);
const chaveCapa = computed(() => (dados.value?.possui_capa ? 1 : null));
const chaveLogo = computed(() => (dados.value?.possui_logotipo ? 1 : null));
const blocosMissao = computed(() => {
  const v = visao.dados.value;
  return [
    { secao: 'MISSAO' as const, rotulo: ti.missao, pagina: v?.missao ?? null },
    { secao: 'VISAO' as const, rotulo: ti.visao, pagina: v?.visao ?? null },
    { secao: 'VALORES' as const, rotulo: ti.valores, pagina: v?.valores ?? null },
  ];
});

function lerAba(): AbaInstitucional {
  const p = rota.params['aba'];
  return ABAS.find((a) => a === p) ?? 'sobre';
}

function carregarAba(a: AbaInstitucional): void {
  if (a === 'fotos') void fotos.carregar();
  else if (a === 'unidades') void unidades.carregar();
}

watch(aba, (a) => {
  void roteador.replace({ name: 'institucional', params: { aba: a === 'sobre' ? undefined : a } });
  carregarAba(a);
});

function abrirPagina(secao: SecaoInstitucional, pagina: PaginaInstitucionalDto | null, titulo: string): void {
  paginaModal.value = { secao, pagina, titulo };
}

async function aoSalvarPagina(): Promise<void> {
  const secao = paginaModal.value?.secao;
  paginaModal.value = null;
  if (secao === 'FOTOS') await fotos.carregar();
  else await visao.carregar();
}

async function aoSalvarDados(): Promise<void> {
  dadosAberto.value = false;
  await visao.carregar();
}

async function confirmarExclusaoFoto(): Promise<void> {
  const foto = fotoExcluir.value;
  if (!foto) return;
  excluindo.value = true;
  try {
    await excluirPaginaInstitucional(foto.id);
    toast.sucesso(ti.fotoExcluida);
    fotoExcluir.value = null;
    await fotos.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

function enderecoUnidade(u: UnidadeInstitucionalDto): string {
  const linha1 = [u.logradouro, u.numero, u.complemento].filter(Boolean).join(', ');
  const linha2 = [u.bairro, u.cidade && u.uf ? `${u.cidade}/${u.uf}` : u.cidade, u.cep ? mascarar(u.cep, 'CEP') : null].filter(Boolean).join(' · ');
  return [linha1, linha2].filter(Boolean).join(' — ');
}

onMounted(() => {
  void visao.carregar();
  carregarAba(aba.value);
});
</script>

<template>
  <LayoutModulo :titulo="ti.titulo" :subtitulo="ti.subtitulo" :migalhas="[{ rotulo: ti.titulo }]">
    <template v-if="podeEditar && aba === 'fotos'" #acoes>
      <BotaoBase :icone="Plus" @click="abrirPagina('FOTOS', null, ti.pagina.tituloNova)">{{ ti.adicionarFoto }}</BotaoBase>
    </template>

    <div class="flex flex-col gap-5">
      <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="ti.rotuloAbas" />
      <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="focus:outline-none">
        <!-- Sobre -->
        <template v-if="aba === 'sobre'">
          <EstadoCarregando v-if="visao.carregando.value && !visao.dados.value" :linhas="6" />
          <EstadoErro v-else-if="visao.erro.value" @tentar="visao.carregar" />
          <div v-else-if="dados" class="flex flex-col gap-5">
            <section class="superficie overflow-hidden">
              <ImagemInstitucional v-if="dados.possui_capa" :chave="chaveCapa" :baixar="() => baixarImagemEmpresa('capa')" :alt="ti.capa" classe="aspect-[21/7]" />
              <div class="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-6">
                <div class="size-20 shrink-0 overflow-hidden rounded-xl border border-borda bg-canvas">
                  <ImagemInstitucional v-if="dados.possui_logotipo" :chave="chaveLogo" :baixar="() => baixarImagemEmpresa('logotipo')" :alt="ti.logotipo" classe="size-20 object-contain" />
                  <div v-else class="grid size-20 place-items-center text-texto-apagado"><Building2 class="size-8" aria-hidden="true" /></div>
                </div>
                <div class="min-w-0 flex-1">
                  <h2 class="font-titulo text-2xl font-bold text-texto">{{ dados.nome_fantasia || dados.razao_social || ti.naoInformado }}</h2>
                  <dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    <div><dt class="text-texto-apagado">{{ ti.razaoSocial }}</dt><dd class="text-texto">{{ dados.razao_social || ti.naoInformado }}</dd></div>
                    <div><dt class="text-texto-apagado">{{ ti.cnpj }}</dt><dd class="tabular-nums text-texto">{{ dados.cnpj ? aplicarMascara(dados.cnpj, '##.###.###/####-##') : ti.naoInformado }}</dd></div>
                    <div><dt class="text-texto-apagado">{{ ti.ramo }}</dt><dd class="text-texto">{{ dados.ramo_atividade || ti.naoInformado }}</dd></div>
                    <div><dt class="text-texto-apagado">{{ ti.fundacao }}</dt><dd class="tabular-nums text-texto">{{ dados.data_fundacao ? formatarData(`${dados.data_fundacao}T12:00:00Z`) : ti.naoInformado }}</dd></div>
                    <div class="sm:col-span-2"><dt class="text-texto-apagado">{{ ti.endereco }}</dt><dd class="text-texto">{{ dados.endereco || ti.naoInformado }}</dd></div>
                  </dl>
                  <a v-if="dados.site_url" :href="dados.site_url" target="_blank" rel="noopener noreferrer" class="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primaria hover:underline">
                    {{ ti.site }} <ExternalLink class="size-4" aria-hidden="true" />
                  </a>
                  <p v-if="dados.atualizado_em" class="mt-3 text-xs tabular-nums text-texto-apagado">{{ ti.atualizadoEm(formatarDataHora(dados.atualizado_em)) }}</p>
                </div>
                <BotaoBase v-if="podeEditar" variante="secundario" tamanho="sm" :icone="Pencil" @click="dadosAberto = true">{{ ti.editarDados }}</BotaoBase>
              </div>
            </section>
            <section class="superficie p-5 sm:p-6">
              <div class="flex items-start justify-between gap-3">
                <h2 class="text-lg font-semibold text-texto">{{ visao.dados.value?.sobre?.titulo ?? ti.abas.sobre }}</h2>
                <BotaoBase
                  v-if="podeEditar"
                  variante="fantasma"
                  tamanho="sm"
                  :icone="Pencil"
                  @click="abrirPagina('SOBRE', visao.dados.value?.sobre ?? null, ti.editar(ti.abas.sobre))"
                >
                  {{ ti.editar(ti.abas.sobre) }}
                </BotaoBase>
              </div>
              <!-- Conteúdo já sanitizado pela API (LAC-09). -->
              <div v-if="visao.dados.value?.sobre?.corpo_html" class="conteudo-rico mt-3 text-texto" v-html="visao.dados.value.sobre.corpo_html" />
              <EstadoVazio v-else :titulo="ti.semSobre" compacto />
            </section>
          </div>
        </template>

        <!-- Missão, visão e valores -->
        <template v-else-if="aba === 'missao'">
          <EstadoCarregando v-if="visao.carregando.value && !visao.dados.value" :linhas="4" />
          <EstadoErro v-else-if="visao.erro.value" @tentar="visao.carregar" />
          <div v-else class="grid gap-4 md:grid-cols-3">
            <section v-for="b in blocosMissao" :key="b.secao" class="superficie flex flex-col p-5">
              <div class="flex items-start justify-between gap-2">
                <h2 class="text-sm font-semibold uppercase tracking-wide text-primaria">{{ b.rotulo }}</h2>
                <button
                  v-if="podeEditar"
                  type="button"
                  class="grid size-10 place-items-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primaria"
                  :aria-label="ti.editar(b.rotulo)"
                  @click="abrirPagina(b.secao, b.pagina, ti.editar(b.rotulo))"
                >
                  <Pencil class="size-4" aria-hidden="true" />
                </button>
              </div>
              <!-- Conteúdo já sanitizado pela API (LAC-09). -->
              <div v-if="b.pagina?.corpo_html" class="conteudo-rico mt-2 text-texto" v-html="b.pagina.corpo_html" />
              <p v-else class="mt-2 text-sm text-texto-apagado">{{ ti.semConteudo }}</p>
            </section>
          </div>
        </template>

        <!-- Fotos -->
        <template v-else-if="aba === 'fotos'">
          <EstadoCarregando v-if="fotos.carregando.value && !fotos.itens.value.length" :linhas="4" />
          <EstadoErro v-else-if="fotos.erro.value" :mensagem="fotos.erro.value" @tentar="fotos.carregar" />
          <EstadoVazio v-else-if="!fotos.itens.value.length" :titulo="ti.semFotos" />
          <template v-else>
            <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <li v-for="f in fotos.itens.value" :key="f.id" class="superficie overflow-hidden">
                <figure>
                  <ImagemInstitucional :chave="f.possui_imagem ? f.id : null" :baixar="baixarImagemPagina" :alt="f.titulo" classe="aspect-[4/3]" />
                  <figcaption class="flex items-center justify-between gap-2 p-3 text-sm text-texto">
                    <span class="min-w-0 truncate">{{ f.titulo }}</span>
                    <button
                      v-if="podeEditar"
                      type="button"
                      class="grid size-10 shrink-0 place-items-center rounded-lg text-perigo transition-colors duration-150 hover:bg-perigo-suave focus-visible:outline-2 focus-visible:outline-primaria"
                      :aria-label="ti.excluirFoto(f.titulo)"
                      @click="fotoExcluir = f"
                    >
                      <Trash2 class="size-4" aria-hidden="true" />
                    </button>
                  </figcaption>
                </figure>
              </li>
            </ul>
            <div v-if="fotos.paginacao.value && fotos.paginacao.value.total > fotos.paginacao.value.por_pagina" class="mt-4 flex justify-center gap-2">
              <BotaoBase variante="secundario" tamanho="sm" :desabilitado="fotos.pagina.value <= 1" @click="fotos.irPara(fotos.pagina.value - 1)">{{ t.comum.anterior }}</BotaoBase>
              <BotaoBase
                variante="secundario"
                tamanho="sm"
                :desabilitado="fotos.pagina.value * fotos.paginacao.value.por_pagina >= fotos.paginacao.value.total"
                @click="fotos.irPara(fotos.pagina.value + 1)"
              >
                {{ t.comum.proxima }}
              </BotaoBase>
            </div>
          </template>
        </template>

        <!-- Unidades -->
        <template v-else>
          <EstadoCarregando v-if="unidades.carregando.value" :linhas="4" />
          <EstadoErro v-else-if="unidades.erro.value" @tentar="unidades.carregar" />
          <EstadoVazio v-else-if="!unidades.dados.value.length" :titulo="ti.semUnidades" />
          <ul v-else class="grid gap-4 sm:grid-cols-2">
            <li v-for="u in unidades.dados.value" :key="u.id" class="superficie flex gap-3 p-5">
              <MapPin class="mt-0.5 size-5 shrink-0 text-primaria" aria-hidden="true" />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="font-semibold text-texto">{{ u.nome }}</h2>
                  <EtiquetaStatus :texto="ti.tipoUnidade[u.tipo]" :tom="u.tipo === 'MATRIZ' ? 'info' : 'neutro'" :icone="Building2" />
                </div>
                <p class="mt-1 text-sm text-texto-secundario">{{ enderecoUnidade(u) || ti.naoInformado }}</p>
              </div>
            </li>
          </ul>
        </template>
      </div>
    </div>

    <ModalDadosInstitucionais :aberto="dadosAberto" :dados="dados" @fechar="dadosAberto = false" @salvo="aoSalvarDados" />
    <ModalPaginaInstitucional
      :aberto="paginaModal !== null"
      :secao="paginaModal?.secao ?? 'SOBRE'"
      :pagina="paginaModal?.pagina ?? null"
      :titulo-modal="paginaModal?.titulo ?? ''"
      @fechar="paginaModal = null"
      @salvo="aoSalvarPagina"
    />
    <ConfirmacaoExclusao
      :aberto="fotoExcluir !== null"
      :titulo="fotoExcluir ? ti.excluirFoto(fotoExcluir.titulo) : ''"
      :carregando="excluindo"
      @fechar="fotoExcluir = null"
      @confirmar="confirmarExclusaoFoto"
    />
  </LayoutModulo>
</template>
