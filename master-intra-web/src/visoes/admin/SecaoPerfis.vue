<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Lock, Plus } from 'lucide-vue-next';
import { criarPerfilEntradaSchema, type ModuloCodigo, type PerfilAcessoDto, type PermissaoCatalogoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useMatrizPermissoes } from '@/composables/useMatrizPermissoes';
import { useMensagens } from '@/composables/useMensagens';
import { alternarPerfilAcesso, atualizarPerfilAcesso, criarPerfilAcesso, listarPerfisAcesso, listarPermissoes } from '@/servicos/acessos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { ROTULO_MODULO } from '@/utils/modulos';

/** RF-ADM-04/05: perfis de acesso com matriz de permissões editável. */
const t = useMensagens();
const tp = t.admin.perfis;
const toast = useToastStore();

const perfis = ref<PerfilAcessoDto[]>([]);
const catalogo = ref<PermissaoCatalogoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);
const selecionadoId = ref<number | null>(null);
const salvando = ref(false);
const matriz = useMatrizPermissoes(catalogo);

const selecionado = computed(() => perfis.value.find((p) => p.id === selecionadoId.value) ?? null);
const somenteLeitura = computed(() => selecionado.value?.sistema === true);
const opcoesModulo = computed(() => matriz.modulos.value.map((m) => ({ valor: m, rotulo: ROTULO_MODULO[m] ?? m })));

const criando = ref(false);
const codigo = ref('');
const nome = ref('');
const descricao = ref('');
const errosNovo = ref<Record<string, string>>({});

function rotuloModulo(m: ModuloCodigo): string {
  return ROTULO_MODULO[m] ?? m;
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    [perfis.value, catalogo.value] = await Promise.all([listarPerfisAcesso(), listarPermissoes()]);
    const primeiro = perfis.value[0];
    if (selecionadoId.value === null && primeiro) selecionar(primeiro);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function selecionar(p: PerfilAcessoDto): void {
  selecionadoId.value = p.id;
  matriz.carregar(p.permissoes);
}

function substituir(p: PerfilAcessoDto): void {
  perfis.value = perfis.value.map((x) => (x.id === p.id ? p : x));
}

async function salvarMatriz(): Promise<void> {
  const p = selecionado.value;
  if (!p) return;
  salvando.value = true;
  try {
    const atualizado = await atualizarPerfilAcesso(p.id, { permissoes: matriz.selecionadas.value });
    substituir(atualizado);
    matriz.carregar(atualizado.permissoes);
    toast.sucesso(tp.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function alternar(): Promise<void> {
  const p = selecionado.value;
  if (!p) return;
  try {
    substituir(await alternarPerfilAcesso(p.id, !p.ativo));
    toast.sucesso(tp.alternado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

function abrirNovo(): void {
  codigo.value = '';
  nome.value = '';
  descricao.value = '';
  errosNovo.value = {};
  criando.value = true;
}

async function criar(): Promise<void> {
  const r = criarPerfilEntradaSchema.safeParse({ codigo: codigo.value, nome: nome.value, descricao: descricao.value.trim() || null, permissoes: [] });
  if (!r.success) {
    errosNovo.value = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.path[0] === 'codigo' ? tp.codigoAjuda : t.comum.campoObrigatorio]));
    return;
  }
  salvando.value = true;
  try {
    const novo = await criarPerfilAcesso(r.data);
    perfis.value = [...perfis.value, novo];
    selecionar(novo);
    criando.value = false;
    toast.sucesso(tp.criado);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <EstadoCarregando v-if="carregando" :linhas="6" />
  <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
  <div v-else class="grid gap-5 xl:grid-cols-[16rem_1fr]">
    <section class="superficie p-3" :aria-label="tp.lista">
      <div class="flex items-center justify-between gap-2 px-1 pb-2">
        <h2 class="text-sm font-semibold text-texto">{{ tp.lista }}</h2>
        <BotaoBase tamanho="sm" variante="secundario" :icone="Plus" @click="abrirNovo">{{ tp.novo }}</BotaoBase>
      </div>
      <EstadoVazio v-if="perfis.length === 0" :titulo="tp.vazio" compacto />
      <ul v-else class="grid gap-1">
        <li v-for="p in perfis" :key="p.id">
          <button
            type="button"
            class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            :class="p.id === selecionadoId ? 'bg-primaria-suave font-semibold text-primaria-forte' : 'text-texto hover:bg-canvas'"
            :aria-current="p.id === selecionadoId ? 'true' : undefined"
            @click="selecionar(p)"
          >
            <span class="truncate">{{ p.nome }}</span>
            <Lock v-if="p.sistema" class="h-3.5 w-3.5 shrink-0 text-texto-apagado" :aria-label="tp.sistema" />
            <span v-else-if="!p.ativo" class="text-xs font-normal text-texto-apagado">{{ tp.inativo }}</span>
          </button>
        </li>
      </ul>
    </section>

    <section v-if="selecionado" class="superficie min-w-0 p-4" :aria-labelledby="'titulo-matriz'">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="titulo-matriz" class="text-base font-semibold text-texto">{{ tp.matriz(selecionado.nome) }}</h2>
          <p class="numeros text-xs text-texto-apagado">{{ selecionado.codigo }}</p>
          <p v-if="somenteLeitura" class="mt-1 flex items-center gap-1 text-xs text-texto-secundario"><Lock class="h-3.5 w-3.5" aria-hidden="true" />{{ tp.sistemaAjuda }}</p>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <EtiquetaStatus :texto="selecionado.ativo ? tp.ativo : tp.inativo" :tom="selecionado.ativo ? 'sucesso' : 'neutro'" />
          <BotaoBase v-if="!somenteLeitura" variante="fantasma" tamanho="sm" @click="alternar">{{ selecionado.ativo ? tp.inativar : tp.reativar }}</BotaoBase>
        </div>
      </div>

      <div class="mt-3 w-full sm:w-60">
        <CampoSelecao v-model="matriz.filtroModulo.value" :opcoes="opcoesModulo" :rotulo="tp.filtrarModulo" :placeholder="tp.todosModulos" />
      </div>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full min-w-[36rem] text-sm">
          <caption class="sr-only">{{ tp.matriz(selecionado.nome) }}</caption>
          <thead>
            <tr class="border-b border-borda text-left text-xs text-texto-secundario">
              <th scope="col" class="py-2 pr-3 font-medium">{{ tp.recurso }}</th>
              <th scope="col" class="py-2 pr-3 font-medium">{{ tp.escopo }}</th>
              <th v-for="a in matriz.acoesPresentes.value" :key="a" scope="col" class="px-2 py-2 text-center font-medium">{{ tp.acoes[a] }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in matriz.linhasVisiveis.value" :key="l.chave" class="border-b border-borda/60">
              <th scope="row" class="py-2 pr-3 text-left font-normal">
                <span class="text-texto">{{ l.recurso }}</span>
                <span class="block text-xs text-texto-apagado">{{ rotuloModulo(l.modulo) }}</span>
              </th>
              <td class="py-2 pr-3 text-texto-secundario">{{ tp.escopos[l.escopo] }}</td>
              <td v-for="a in matriz.acoesPresentes.value" :key="a" class="px-2 py-2 text-center">
                <label v-if="l.celulas[a]" class="inline-flex h-11 w-11 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    class="h-4 w-4 rounded border-borda text-primaria focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria disabled:cursor-not-allowed"
                    :checked="matriz.marcadas.value.has(l.celulas[a]?.codigo ?? '')"
                    :disabled="somenteLeitura"
                    :aria-label="tp.permissao(tp.acoes[a], l.recurso)"
                    :title="l.celulas[a]?.descricao"
                    @change="matriz.alternar(l.celulas[a]?.codigo ?? '')"
                  />
                </label>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!somenteLeitura" class="mt-4 flex flex-wrap items-center justify-end gap-2">
        <span v-if="matriz.pendentes.value > 0" class="mr-auto text-sm text-alerta" role="status">{{ tp.pendentes(matriz.pendentes.value) }}</span>
        <BotaoBase variante="secundario" :desabilitado="matriz.pendentes.value === 0" @click="matriz.descartar">{{ tp.descartar }}</BotaoBase>
        <BotaoBase :desabilitado="matriz.pendentes.value === 0" :carregando="salvando" @click="salvarMatriz">{{ tp.salvar }}</BotaoBase>
      </div>
    </section>
    <EstadoVazio v-else :titulo="tp.selecione" />
  </div>

  <ModalBase :aberto="criando" :titulo="tp.novo" @fechar="criando = false">
    <div class="grid gap-4">
      <CampoTexto v-model="codigo" :rotulo="tp.campos.codigo" obrigatorio :maxlength="60" :ajuda="tp.codigoAjuda" autocomplete="off" :erro="errosNovo['codigo']" />
      <CampoTexto v-model="nome" :rotulo="tp.campos.nome" obrigatorio :maxlength="100" :erro="errosNovo['nome']" />
      <CampoTexto v-model="descricao" :rotulo="tp.campos.descricao" :maxlength="255" />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="criando = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="criar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
