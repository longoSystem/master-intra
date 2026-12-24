<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { Ban, CircleCheck, KeyRound, Lock, Upload, UserPlus } from 'lucide-vue-next';
import { useRouter } from 'vue-router';
import { SituacaoUsuario, type PaginacaoMeta, type UsuarioDto } from '@master-intra/contratos';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { inativarUsuario, listarUsuarios, reativarUsuario } from '@/servicos/usuarios';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import ModalPerfisUsuario from '@/visoes/admin/ModalPerfisUsuario.vue';
import ModalTransferir from '@/visoes/admin/ModalTransferir.vue';

type Situacao = (typeof SituacaoUsuario)[keyof typeof SituacaoUsuario];

/** RF-ADM-01/10: lista de usuários com busca, situação e ações por linha. */
const t = useMensagens();
const tu = t.admin.usuarios;
const auth = useAuthStore();
const toast = useToastStore();
const roteador = useRouter();
const podeGerenciar = computed(() => auth.pode('ADM', 'GERENCIAR'));

const VISUAL: Readonly<Record<Situacao, { tom: TomStatus; icone: typeof CircleCheck }>> = {
  ATIVO: { tom: 'sucesso', icone: CircleCheck },
  INATIVO: { tom: 'neutro', icone: Ban },
  BLOQUEADO: { tom: 'perigo', icone: Lock },
  PRIMEIRO_ACESSO: { tom: 'info', icone: KeyRound },
};

const busca = ref('');
const situacao = ref<Situacao | null>(null);
const pagina = ref(1);
const itens = ref<UsuarioDto[]>([]);
const paginacao = ref<PaginacaoMeta | null>(null);
const carregando = ref(false);
const erro = ref<string | null>(null);
const inativando = ref<UsuarioDto | null>(null);
const processando = ref(false);
const transferindo = ref<UsuarioDto | null>(null);
const perfisDe = ref<UsuarioDto | null>(null);

const opcoesSituacao = Object.values(SituacaoUsuario).map((v) => ({ valor: v, rotulo: tu.situacoes[v] }));
const colunas = computed<ColunaTabela[]>(() => [
  { chave: 'nome', rotulo: tu.colunas.nome },
  { chave: 'matricula', rotulo: tu.colunas.matricula },
  { chave: 'situacao', rotulo: tu.colunas.situacao },
  ...(podeGerenciar.value ? [{ chave: 'acoes', rotulo: tu.colunas.acoes, classe: 'text-right' }] : []),
]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const r = await listarUsuarios({ pagina: pagina.value, busca: busca.value, ...(situacao.value ? { situacao: situacao.value } : {}) });
    itens.value = r.itens;
    paginacao.value = r.paginacao;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

function irPara(p: number): void {
  pagina.value = p;
  void carregar();
}

let temporizador: ReturnType<typeof setTimeout> | undefined;
watch(busca, () => {
  clearTimeout(temporizador);
  temporizador = setTimeout(() => irPara(1), 300);
});
watch(situacao, () => irPara(1));

function acoes(u: UsuarioDto): AcaoMenu[] {
  const lista: AcaoMenu[] = [
    { rotulo: tu.editar, executar: () => void roteador.push(`/admin/usuarios/${u.id}`) },
    { rotulo: tu.perfis, executar: () => (perfisDe.value = u) },
    { rotulo: tu.transferir, executar: () => (transferindo.value = u) },
  ];
  if (u.situacao === 'INATIVO') lista.push({ rotulo: tu.reativar, executar: () => void reativar(u) });
  else lista.push({ rotulo: tu.inativar, perigo: true, executar: () => (inativando.value = u) });
  return lista;
}

async function reativar(u: UsuarioDto): Promise<void> {
  try {
    await reativarUsuario(u.id);
    toast.sucesso(tu.reativado);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function inativar(): Promise<void> {
  if (!inativando.value) return;
  processando.value = true;
  try {
    await inativarUsuario(inativando.value.id);
    toast.sucesso(tu.inativado);
    inativando.value = null;
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <TabelaDados :itens="itens" :colunas="colunas" :legenda="t.admin.secoes.usuarios" :paginacao="paginacao" :carregando="carregando" :erro="erro" :texto-vazio="tu.vazio" @pagina="irPara" @tentar="carregar">
    <template #ferramentas>
      <div class="flex w-full flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1 sm:max-w-xs"><CampoTexto v-model="busca" tipo="search" :rotulo="tu.buscar" rotulo-oculto :placeholder="tu.buscar" /></div>
        <div class="w-full sm:w-44"><CampoSelecao v-model="situacao" :opcoes="opcoesSituacao" :rotulo="tu.situacao" rotulo-oculto :placeholder="tu.todas" /></div>
        <div v-if="podeGerenciar" class="flex gap-2 sm:ml-auto">
          <BotaoBase variante="secundario" tamanho="sm" :icone="Upload" @click="roteador.push('/admin/usuarios/importar')">{{ tu.importar }}</BotaoBase>
          <BotaoBase tamanho="sm" :icone="UserPlus" @click="roteador.push('/admin/usuarios/novo')">{{ tu.novo }}</BotaoBase>
        </div>
      </div>
    </template>
    <template #celula-nome="{ item }">
      <span class="font-medium text-texto">{{ item.nome }}</span>
      <span class="block text-xs text-texto-apagado">{{ item.email }}</span>
    </template>
    <template #celula-matricula="{ item }"><span class="numeros">{{ item.matricula ?? '–' }}</span></template>
    <template #celula-situacao="{ item }">
      <EtiquetaStatus :texto="tu.situacoes[item.situacao]" :tom="VISUAL[item.situacao].tom" :icone="VISUAL[item.situacao].icone" />
    </template>
    <template #celula-acoes="{ item }">
      <div class="flex justify-end"><MenuAcoes :rotulo="tu.acoes(item.nome)" :acoes="acoes(item)" /></div>
    </template>
  </TabelaDados>

  <ConfirmacaoExclusao
    :aberto="inativando !== null"
    :titulo="tu.inativarTitulo"
    :texto="inativando ? tu.inativarTexto(inativando.nome) : ''"
    :carregando="processando"
    :rotulo-confirmar="tu.inativar"
    @fechar="inativando = null"
    @confirmar="inativar"
  />
  <ModalTransferir :aberto="transferindo !== null" :usuario="transferindo" @fechar="transferindo = null" @salvo="transferindo = null" />
  <ModalPerfisUsuario :aberto="perfisDe !== null" :usuario="perfisDe" @fechar="perfisDe = null" />
</template>
