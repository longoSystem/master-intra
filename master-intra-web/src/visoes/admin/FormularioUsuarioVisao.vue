<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  atualizarUsuarioEntradaSchema,
  criarUsuarioEntradaSchema,
  type MovimentacaoDto,
  type PerfilAcessoDto,
  type UsuarioDetalheDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoMascara from '@/componentes/base/CampoMascara.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useOpcoesEstrutura } from '@/composables/useOpcoesEstrutura';
import { listarPerfisAcesso } from '@/servicos/acessos';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { atualizarUsuario, buscarUsuario, criarUsuario, listarMovimentacoes } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';
import { buscarUsuariosAtivos } from '@/visoes/admin/buscaUsuarios';
import { formatarDataCivil } from '@/utils/formatacao';

/** RF-ADM-01: formulário longo de usuário (página própria). Só nome e e-mail são obrigatórios. */
const t = useMensagens();
const tu = t.admin.usuarios;
const c = tu.campos;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();
const estrutura = useOpcoesEstrutura();

const id = computed(() => {
  const v = Number(rota.params['id']);
  return Number.isInteger(v) && v > 0 ? v : null;
});
const editando = computed(() => id.value !== null);

const carregando = ref(true);
const erroCarga = ref<string | null>(null);
const salvando = ref(false);
const erros = ref<Record<string, string>>({});
const original = ref<UsuarioDetalheDto | null>(null);
const movimentacoes = ref<MovimentacaoDto[]>([]);
const perfisDisponiveis = ref<PerfilAcessoDto[]>([]);

const nome = ref('');
const email = ref('');
const cpf = ref('');
const matricula = ref('');
const nascimento = ref<string | null>(null);
const admissao = ref<string | null>(null);
const superior = ref<PessoaEncontrada | null>(null);
const unidadeId = ref<number | null>(null);
const departamentoId = ref<number | null>(null);
const cargoId = ref<number | null>(null);
const ramal = ref('');
const telefone = ref('');
const externo = ref(false);
const perfilIds = ref<number[]>([]);
const vigenteDesde = ref<string | null>(null);

const titulo = computed(() => (editando.value ? tu.editar : tu.novo));
const migalhas = computed(() => [
  { rotulo: t.admin.titulo, para: '/admin/usuarios' },
  { rotulo: t.admin.secoes.usuarios, para: '/admin/usuarios' },
  { rotulo: titulo.value },
]);

function vazioParaNull(v: string): string | null {
  const s = v.trim();
  return s === '' ? null : s;
}

function alternarPerfil(perfilId: number, marcado: boolean): void {
  perfilIds.value = marcado ? [...perfilIds.value, perfilId] : perfilIds.value.filter((p) => p !== perfilId);
}

async function carregar(): Promise<void> {
  carregando.value = true;
  erroCarga.value = null;
  try {
    await estrutura.carregar();
    if (id.value === null) {
      perfisDisponiveis.value = (await listarPerfisAcesso()).filter((p) => p.ativo);
      return;
    }
    const [u, m] = await Promise.all([buscarUsuario(id.value), listarMovimentacoes(id.value)]);
    original.value = u;
    movimentacoes.value = m;
    nome.value = u.nome;
    email.value = u.email;
    cpf.value = u.cpf ?? '';
    matricula.value = u.matricula ?? '';
    nascimento.value = u.nascimento;
    admissao.value = u.admissao;
    unidadeId.value = u.unidade_id;
    departamentoId.value = u.departamento_id;
    cargoId.value = u.cargo_id;
    ramal.value = u.ramal ?? '';
    telefone.value = u.telefone ?? '';
    externo.value = u.externo;
    if (u.superior_id !== null) {
      const s = await buscarUsuario(u.superior_id).catch(() => null);
      superior.value = { id: u.superior_id, nome: s?.nome ?? `#${u.superior_id}` };
    }
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      void roteador.replace({ name: 'sem-acesso' });
      return;
    }
    erroCarga.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function dadosComuns() {
  return {
    nome: nome.value,
    email: email.value,
    cpf: vazioParaNull(cpf.value),
    matricula: vazioParaNull(matricula.value),
    nascimento: nascimento.value,
    admissao: admissao.value,
    superior_id: superior.value?.id ?? null,
    unidade_id: unidadeId.value,
    departamento_id: departamentoId.value,
    cargo_id: cargoId.value,
    ramal: vazioParaNull(ramal.value),
    telefone: vazioParaNull(telefone.value),
    externo: externo.value,
  };
}

async function salvar(): Promise<void> {
  erros.value = {};
  const r = editando.value
    ? atualizarUsuarioEntradaSchema.safeParse({ ...dadosComuns(), ...(vigenteDesde.value ? { vigente_desde: vigenteDesde.value } : {}) })
    : criarUsuarioEntradaSchema.safeParse({ ...dadosComuns(), perfil_ids: perfilIds.value });
  if (!r.success) {
    erros.value = Object.fromEntries(
      r.error.issues.map((i) => [String(i.path[0]), i.code === 'too_small' || i.code === 'invalid_type' ? t.comum.campoObrigatorio : i.message]),
    );
    return;
  }
  salvando.value = true;
  try {
    if (id.value !== null && editando.value) {
      await atualizarUsuario(id.value, r.data);
      toast.sucesso(tu.salvo);
    } else {
      await criarUsuario(criarUsuarioEntradaSchema.parse(r.data));
      toast.sucesso(tu.criado);
    }
    void roteador.push('/admin/usuarios');
  } catch (e) {
    const erro = extrairErro(e);
    toast.erro(erro.mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo :titulo="titulo" :subtitulo="tu.somenteObrigatorios" :migalhas="migalhas">
    <EstadoCarregando v-if="carregando" :linhas="6" />
    <EstadoErro v-else-if="erroCarga" :mensagem="erroCarga" @tentar="carregar" />
    <form v-else class="grid max-w-4xl gap-5" novalidate @submit.prevent="salvar">
      <fieldset class="superficie grid gap-4 p-5 sm:grid-cols-2">
        <legend class="sr-only">{{ tu.secoesFormulario.pessoal }}</legend>
        <h2 class="text-base font-semibold text-texto sm:col-span-2" aria-hidden="true">{{ tu.secoesFormulario.pessoal }}</h2>
        <CampoTexto v-model="nome" class="sm:col-span-2" :rotulo="c.nome" obrigatorio :maxlength="150" autocomplete="off" :erro="erros['nome']" />
        <CampoTexto v-model="email" tipo="email" :rotulo="c.email" obrigatorio autocomplete="off" :erro="erros['email']" />
        <CampoMascara v-model="cpf" mascara="CPF" :rotulo="c.cpf" autocomplete="off" :erro="erros['cpf']" />
        <CampoDataCivil v-model="nascimento" :rotulo="c.nascimento" :erro="erros['nascimento']" />
        <CampoMascara v-model="telefone" mascara="TELEFONE" :rotulo="c.telefone" autocomplete="off" :erro="erros['telefone']" />
      </fieldset>

      <fieldset class="superficie grid gap-4 p-5 sm:grid-cols-2">
        <legend class="sr-only">{{ tu.secoesFormulario.vinculo }}</legend>
        <h2 class="text-base font-semibold text-texto sm:col-span-2" aria-hidden="true">{{ tu.secoesFormulario.vinculo }}</h2>
        <CampoTexto v-model="matricula" :rotulo="c.matricula" :maxlength="40" autocomplete="off" :erro="erros['matricula']" />
        <CampoDataCivil v-model="admissao" :rotulo="c.admissao" :erro="erros['admissao']" />
        <CampoSelecao v-model="unidadeId" :opcoes="estrutura.unidades.value" :rotulo="c.unidade" :placeholder="tu.nenhum" />
        <CampoSelecao v-model="departamentoId" :opcoes="estrutura.departamentos.value" :rotulo="c.departamento" :placeholder="tu.nenhum" />
        <CampoSelecao v-model="cargoId" :opcoes="estrutura.cargos.value" :rotulo="c.cargo" :placeholder="tu.nenhum" />
        <CampoTexto v-model="ramal" :rotulo="c.ramal" :maxlength="20" inputmode="numeric" autocomplete="off" :erro="erros['ramal']" />
        <div class="sm:col-span-2">
          <BuscaPessoa v-model="superior" :rotulo="c.superior" :buscar="buscarUsuariosAtivos" :ajuda="tu.digiteParaBuscar" :ignorar="id ? [id] : []" :erro="erros['superior_id']" />
        </div>
        <CampoDataCivil v-if="editando" v-model="vigenteDesde" :rotulo="c.vigente_desde" :ajuda="tu.vigenteAjuda" />
      </fieldset>

      <fieldset class="superficie grid gap-4 p-5">
        <legend class="sr-only">{{ tu.secoesFormulario.acesso }}</legend>
        <h2 class="text-base font-semibold text-texto" aria-hidden="true">{{ tu.secoesFormulario.acesso }}</h2>
        <CaixaSelecao v-model="externo" :rotulo="c.externo" :descricao="tu.externoDescricao" />
        <div v-if="!editando && perfisDisponiveis.length > 0">
          <p class="rotulo-campo">{{ c.perfis }}</p>
          <div class="mt-2 grid gap-2 sm:grid-cols-2">
            <CaixaSelecao
              v-for="p in perfisDisponiveis"
              :key="p.id"
              :model-value="perfilIds.includes(p.id)"
              :rotulo="p.nome"
              :descricao="p.descricao ?? undefined"
              @update:model-value="(v: boolean) => alternarPerfil(p.id, v)"
            />
          </div>
        </div>
      </fieldset>

      <section v-if="editando" class="superficie p-5" :aria-label="tu.movimentacoes">
        <h2 class="text-base font-semibold text-texto">{{ tu.movimentacoes }}</h2>
        <p v-if="movimentacoes.length === 0" class="mt-2 text-sm text-texto-secundario">{{ tu.semMovimentacoes }}</p>
        <ol v-else class="mt-3 grid gap-3 border-l-2 border-borda pl-4">
          <li v-for="m in movimentacoes" :key="m.id" class="text-sm">
            <p class="numeros text-xs text-texto-apagado">{{ tu.vigencia(formatarDataCivil(m.vigente_desde), m.vigente_ate ? formatarDataCivil(m.vigente_ate) : null) }}</p>
            <p class="text-texto">
              {{ estrutura.nome(estrutura.cargos.value, m.cargo_id) }} · {{ estrutura.nome(estrutura.departamentos.value, m.departamento_id) }} ·
              {{ estrutura.nome(estrutura.unidades.value, m.unidade_id) }}
            </p>
          </li>
        </ol>
      </section>

      <div class="flex flex-wrap justify-end gap-2">
        <BotaoBase variante="secundario" @click="roteador.push('/admin/usuarios')">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
      </div>
    </form>
  </LayoutModulo>
</template>
