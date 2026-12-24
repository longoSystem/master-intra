<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { ChevronRight, Network } from 'lucide-vue-next';
import { criarDepartamentoEntradaSchema, type DepartamentoDto } from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import MenuAcoes from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { mapaErros, textoOuNulo, useCadastroEstrutura } from '@/composables/useCadastroEstrutura';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarEstrutura, criarEstrutura, listarEstrutura } from '@/servicos/estrutura';
import { buscarUsuario } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import BarraFiltrosEstrutura from '@/visoes/estrutura/BarraFiltrosEstrutura.vue';
import SituacaoEstrutura from '@/visoes/estrutura/SituacaoEstrutura.vue';
import { idsDescendentes, montarLinhasArvore } from '@/visoes/estrutura/arvoreDepartamentos';

/** RF-EST-02: departamentos em árvore (superior → subordinados), com responsável. */
const t = useMensagens();
const tc = t.estrutura.comum;
const td = t.estrutura.departamentos;
const toast = useToastStore();

const todos = shallowRef<readonly DepartamentoDto[]>([]);
const carregando = ref(false);
const erro = ref<string | null>(null);
const busca = ref('');
const incluirInativos = ref(false);
const expandidos = ref(new Set<number>());

async function carregarTodos(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const acumulado: DepartamentoDto[] = [];
    for (let pagina = 1; ; pagina += 1) {
      const r = await listarEstrutura('departamentos', { pagina, porPagina: 100, incluirInativos: incluirInativos.value });
      acumulado.push(...r.itens);
      if (r.itens.length === 0 || acumulado.length >= r.paginacao.total) break;
    }
    todos.value = acumulado;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

const c = useCadastroEstrutura('departamentos', { recarregar: carregarTodos });
watch(incluirInativos, carregarTodos);

const linhas = computed(() => montarLinhasArvore(todos.value, expandidos.value, busca.value));

function alternarNo(id: number): void {
  const novo = new Set(expandidos.value);
  if (novo.has(id)) novo.delete(id);
  else novo.add(id);
  expandidos.value = novo;
}

// Formulário
const aberto = ref(false);
const editando = ref<DepartamentoDto | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});
const nome = ref('');
const sigla = ref('');
const superiorId = ref<number | null>(null);
const responsavel = ref<PessoaEncontrada | null>(null);

const opcoesSuperior = computed(() => {
  const bloqueados = editando.value ? idsDescendentes(todos.value, editando.value.id) : new Set<number>();
  const opcoes = todos.value
    .filter((d) => d.ativo && !bloqueados.has(d.id))
    .map((d) => ({ valor: d.id, rotulo: d.sigla ? `${d.nome} (${d.sigla})` : d.nome }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
  // 0 = departamento principal (sem superior); ids reais são sempre positivos.
  return [{ valor: 0, rotulo: td.raiz }, ...opcoes];
});

async function abrir(d: DepartamentoDto | null, superior: number | null = null): Promise<void> {
  editando.value = d;
  nome.value = d?.nome ?? '';
  sigla.value = d?.sigla ?? '';
  superiorId.value = d?.superior_id ?? superior ?? 0;
  responsavel.value = null;
  erros.value = {};
  aberto.value = true;
  if (d?.responsavel_id) {
    const id = d.responsavel_id;
    const u = await buscarUsuario(id).catch(() => null);
    responsavel.value = { id, nome: u?.nome ?? `#${id}` };
  }
}

async function salvar(): Promise<void> {
  const r = criarDepartamentoEntradaSchema.safeParse({
    nome: nome.value,
    sigla: textoOuNulo(sigla.value),
    superior_id: superiorId.value || null,
    responsavel_id: responsavel.value?.id ?? null,
  });
  if (!r.success) {
    erros.value = mapaErros(r.error.issues, t.comum.campoObrigatorio);
    return;
  }
  salvando.value = true;
  try {
    if (editando.value) await atualizarEstrutura('departamentos', editando.value.id, r.data);
    else await criarEstrutura('departamentos', r.data);
    if (r.data.superior_id) expandidos.value = new Set([...expandidos.value, r.data.superior_id]);
    toast.sucesso(tc.salvo);
    aberto.value = false;
    await carregarTodos();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregarTodos);
</script>

<template>
  <section class="superficie overflow-hidden" :aria-label="td.arvore">
    <div class="border-b border-borda px-4 py-2">
      <BarraFiltrosEstrutura v-model:busca="busca" v-model:incluir-inativos="incluirInativos" :rotulo-novo="td.novo" :pode-gerenciar="c.podeGerenciar.value" @novo="abrir(null)" />
    </div>
    <div v-if="carregando" class="p-4"><EstadoCarregando /></div>
    <div v-else-if="erro" class="p-4"><EstadoErro :mensagem="erro" @tentar="carregarTodos" /></div>
    <EstadoVazio v-else-if="linhas.length === 0" :titulo="tc.vazio" :icone="Network" />
    <ul v-else class="divide-y divide-borda">
      <li v-for="l in linhas" :key="l.departamento.id" class="flex items-center gap-2 py-1.5 pr-3" :style="{ paddingLeft: `${0.75 + l.nivel * 1.5}rem` }">
        <button
          v-if="l.filhos > 0"
          type="button"
          class="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-texto-secundario transition-colors duration-150 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primaria"
          :aria-expanded="l.expandido"
          :aria-label="l.expandido ? td.recolher(l.departamento.nome) : td.expandir(l.departamento.nome)"
          @click="alternarNo(l.departamento.id)"
        >
          <ChevronRight class="size-4 transition-transform duration-150" :class="l.expandido ? 'rotate-90' : ''" aria-hidden="true" />
        </button>
        <span v-else class="size-11 shrink-0" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium text-texto">
            {{ l.departamento.nome }}
            <span v-if="l.departamento.sigla" class="font-normal text-texto-apagado">({{ l.departamento.sigla }})</span>
          </p>
          <p class="text-xs text-texto-apagado">
            <template v-if="l.filhos > 0">{{ td.subordinados(l.filhos) }}</template>
            <template v-if="l.filhos > 0 && !l.departamento.responsavel_id"> · </template>
            <template v-if="!l.departamento.responsavel_id">{{ td.semResponsavel }}</template>
          </p>
        </div>
        <SituacaoEstrutura :ativo="l.departamento.ativo" class="hidden sm:inline-flex" />
        <MenuAcoes
          v-if="c.podeGerenciar.value"
          :rotulo="tc.acoesDe(l.departamento.nome)"
          :acoes="c.acoes(l.departamento, () => abrir(l.departamento), [{ rotulo: td.novo, icone: Network, executar: () => abrir(null, l.departamento.id) }])"
        />
      </li>
    </ul>
  </section>

  <ModalBase :aberto="aberto" :titulo="editando ? td.editar : td.novo" largura="lg" :fechar-ao-clicar-fora="false" @fechar="aberto = false">
    <div class="grid gap-4 sm:grid-cols-3">
      <CampoTexto v-model="nome" class="sm:col-span-2" :rotulo="td.campos.nome" obrigatorio :maxlength="150" :erro="erros['nome']" />
      <CampoTexto v-model="sigla" :rotulo="td.campos.sigla" :maxlength="20" :erro="erros['sigla']" />
      <CampoSelecao v-model="superiorId" class="sm:col-span-3" :opcoes="opcoesSuperior" :rotulo="td.campos.superior" :erro="erros['superior_id']" />
      <BuscaPessoa v-model="responsavel" class="sm:col-span-3" :rotulo="td.campos.responsavel" :buscar="buscarUsuariosAtivos" :erro="erros['responsavel_id']" />
    </div>
    <template #rodape>
      <BotaoBase variante="secundario" @click="aberto = false">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>

  <ConfirmacaoExclusao
    :aberto="c.excluindo.value !== null"
    :titulo="c.excluindo.value ? tc.excluirTitulo(c.excluindo.value.nome) : ''"
    :texto="tc.excluirTexto"
    :carregando="c.processando.value"
    @fechar="c.excluindo.value = null"
    @confirmar="c.confirmarExclusao"
  />
</template>
