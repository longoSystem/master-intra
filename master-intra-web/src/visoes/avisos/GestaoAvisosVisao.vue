<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { BarChart3, Pencil, StopCircle, Trash2 } from 'lucide-vue-next';
import type { AvisoResumoDto } from '@master-intra/contratos';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import type { TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { encerrarAviso, excluirAviso, listarAvisosGestao } from '@/servicos/avisos';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';
import ModalAlcanceAviso from '@/visoes/avisos/ModalAlcanceAviso.vue';
import ModalFormularioAviso from '@/visoes/avisos/ModalFormularioAviso.vue';

/** RF-AVI-07/08: gestão (criar, editar, encerrar, excluir) e alcance. */
const t = useMensagens();
const ta = t.avisos;
const tg = ta.gestao;
const toast = useToastStore();
const lista = useListaPaginada<AvisoResumoDto>((pagina) => listarAvisosGestao({ pagina }));

const formAberto = ref(false);
const editandoId = ref<number | null>(null);
const alcanceId = ref<number | null>(null);
const excluindo = ref<AvisoResumoDto | null>(null);
const processando = ref(false);

const TOM: Readonly<Record<AvisoResumoDto['status'], TomStatus>> = { RASCUNHO: 'neutro', AGENDADO: 'info', PUBLICADO: 'sucesso', ARQUIVADO: 'neutro' };

function abrirFormulario(id: number | null): void {
  editandoId.value = id;
  formAberto.value = true;
}

function acoes(a: AvisoResumoDto): AcaoMenu[] {
  const itens: AcaoMenu[] = [
    { rotulo: tg.editar, icone: Pencil, executar: () => abrirFormulario(a.id) },
    { rotulo: tg.alcance, icone: BarChart3, executar: () => (alcanceId.value = a.id) },
  ];
  if (a.status === 'PUBLICADO' && !a.expirado) itens.push({ rotulo: tg.encerrar, icone: StopCircle, executar: () => void encerrar(a.id) });
  itens.push({ rotulo: tg.excluir, icone: Trash2, perigo: true, executar: () => (excluindo.value = a) });
  return itens;
}

async function encerrar(id: number): Promise<void> {
  try {
    await encerrarAviso(id);
    toast.sucesso(tg.encerrado);
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function confirmarExclusao(): Promise<void> {
  if (!excluindo.value) return;
  processando.value = true;
  try {
    await excluirAviso(excluindo.value.id);
    toast.sucesso(tg.excluido);
    excluindo.value = null;
    await lista.carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

async function aoSalvar(): Promise<void> {
  formAberto.value = false;
  await lista.carregar();
}

onMounted(lista.carregar);
</script>

<template>
  <LayoutModulo
    :titulo="tg.titulo"
    :migalhas="[{ rotulo: ta.titulo, para: '/avisos' }, { rotulo: tg.titulo }]"
    pode-adicionar
    :rotulo-adicionar="tg.adicionar"
    @adicionar="abrirFormulario(null)"
  >
    <TabelaDados
      :itens="lista.itens.value"
      :colunas="[
        { chave: 'titulo', rotulo: tg.colunas.titulo },
        { chave: 'status', rotulo: tg.colunas.status },
        { chave: 'publicado_em', rotulo: tg.colunas.publicacao },
        { chave: 'expira_em', rotulo: tg.colunas.expiracao },
        { chave: 'acoes', rotulo: tg.colunas.acoes, classe: 'text-right' },
      ]"
      :legenda="tg.legenda"
      :paginacao="lista.paginacao.value"
      :carregando="lista.carregando.value"
      :erro="lista.erro.value"
      :texto-vazio="tg.vazio"
      @pagina="lista.irPara"
      @tentar="lista.carregar"
    >
      <template #celula-titulo="{ item }">
        <span class="font-medium text-texto">{{ item.titulo }}</span>
        <span class="block text-xs text-texto-apagado">{{ ta.por(item.autor.nome) }}</span>
      </template>
      <template #celula-status="{ item }">
        <EtiquetaStatus :texto="item.expirado ? ta.expirado : ta.status[item.status]" :tom="item.expirado ? 'neutro' : TOM[item.status]" />
      </template>
      <template #celula-publicado_em="{ item }"><span class="tabular-nums">{{ formatarDataHora(item.publicado_em) || '—' }}</span></template>
      <template #celula-expira_em="{ item }"><span class="tabular-nums">{{ formatarDataHora(item.expira_em) || '—' }}</span></template>
      <template #celula-acoes="{ item }">
        <div class="flex justify-end"><MenuAcoes :rotulo="tg.acoes(item.titulo)" :acoes="acoes(item)" /></div>
      </template>
    </TabelaDados>

    <ModalFormularioAviso :aberto="formAberto" :aviso-id="editandoId" @fechar="formAberto = false" @salvo="aoSalvar" />
    <ModalAlcanceAviso :aviso-id="alcanceId" @fechar="alcanceId = null" />
    <ConfirmacaoExclusao
      :aberto="excluindo !== null"
      :titulo="excluindo ? `${tg.excluir}: ${excluindo.titulo}` : ''"
      :carregando="processando"
      @fechar="excluindo = null"
      @confirmar="confirmarExclusao"
    />
  </LayoutModulo>
</template>
