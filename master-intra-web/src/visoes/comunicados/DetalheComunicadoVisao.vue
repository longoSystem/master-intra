<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Archive, ArchiveRestore, Ban, FileDown, FilePen, Paperclip, Pencil, StopCircle } from 'lucide-vue-next';
import type { ComunicadoDetalheDto, EventoComunicadoDto, PosicionamentoDto } from '@master-intra/contratos';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import {
  arquivarComunicado,
  baixarAnexoComunicado,
  baixarPdfComunicado,
  buscarComunicado,
  cancelarComunicado,
  encerrarComunicado,
  listarHistoricoComunicado,
  listarPosicionamentos,
} from '@/servicos/comunicados';
import { ehNaoEncontrado, extrairErro } from '@/servicos/erros';
import { useLayoutStore } from '@/stores/layout';
import { useToastStore } from '@/stores/toast';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarDataHora } from '@/utils/formatacao';
import PainelDetalhesComunicado from '@/visoes/comunicados/PainelDetalhesComunicado.vue';
import PosicionamentoComunicado from '@/visoes/comunicados/PosicionamentoComunicado.vue';
import { agruparDestinatarios, etiquetaSituacao, podeEncerrar } from '@/visoes/comunicados/regrasComunicado';

/** RF-COM-13..17/20: documento + painel lateral, posicionamento, histórico, alcance, PDF e encerramento (13.6). */
const t = useMensagens();
const tc = t.comunicados;
const td = tc.detalhe;
const rota = useRoute();
const roteador = useRouter();
const toast = useToastStore();
const layout = useLayoutStore();

type Aba = 'posicionamentos' | 'historico' | 'alcance';
const id = computed(() => Number(rota.params['id']));
const veioDoArquivo = computed(() => rota.query['arquivado'] === '1');
const comunicado = shallowRef<ComunicadoDetalheDto | null>(null);
const posicionamentos = shallowRef<readonly PosicionamentoDto[]>([]);
const historico = shallowRef<readonly EventoComunicadoDto[]>([]);
const carregando = ref(true);
const falhou = ref(false);
const aba = ref<Aba>('posicionamentos');
const abasRef = ref<{ idPainel: (valor: Aba) => string } | null>(null);
const confirmando = ref<'encerrar' | 'cancelar' | null>(null);
const processando = ref(false);

const privilegiado = computed(() => comunicado.value?.alcance != null);
const abas = computed(() => {
  const lista: { valor: Aba; rotulo: string }[] = [{ valor: 'posicionamentos', rotulo: td.abas.posicionamentos }];
  if (privilegiado.value) lista.push({ valor: 'historico', rotulo: td.abas.historico }, { valor: 'alcance', rotulo: td.abas.alcance });
  return lista;
});
const destinatariosAlcance = computed(() => {
  if (!comunicado.value) return [];
  const g = agruparDestinatarios(comunicado.value);
  return [...g.responsaveis, ...g.copias, ...g.copiasOcultas];
});

const acoesMenu = computed<AcaoMenu[]>(() => {
  const c = comunicado.value;
  if (!c || !privilegiado.value) return [];
  const lista: AcaoMenu[] = [];
  if (c.pode_editar) {
    lista.push({ rotulo: td.editar, icone: Pencil, executar: () => void roteador.push({ name: 'comunicado-editar', params: { id: c.id } }) });
    lista.push({ rotulo: td.cancelar, icone: Ban, perigo: true, executar: () => (confirmando.value = 'cancelar') });
  }
  if (c.status_exibicao === 'EM_ANDAMENTO' || c.status_exibicao === 'CONCLUIDO') {
    lista.push({ rotulo: td.corrigir, icone: FilePen, executar: () => void roteador.push({ name: 'comunicado-novo', query: { origem: String(c.id) } }) });
  }
  if (c.status_exibicao === 'CONCLUIDO' || c.status_exibicao === 'CANCELADO') {
    lista.push(
      veioDoArquivo.value
        ? { rotulo: td.desarquivar, icone: ArchiveRestore, executar: () => void arquivar(false) }
        : { rotulo: td.arquivar, icone: Archive, executar: () => void arquivar(true) },
    );
  }
  return lista;
});

async function carregar(): Promise<void> {
  carregando.value = true;
  falhou.value = false;
  try {
    const detalhe = await buscarComunicado(id.value);
    comunicado.value = detalhe;
    const [pos, hist] = await Promise.all([
      listarPosicionamentos(detalhe.id).catch(() => []),
      detalhe.alcance !== null ? listarHistoricoComunicado(detalhe.id).catch(() => []) : Promise.resolve([]),
    ]);
    posicionamentos.value = pos;
    historico.value = hist;
  } catch (e) {
    if (ehNaoEncontrado(e)) {
      await roteador.replace({ name: 'sem-acesso' });
      return;
    }
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

async function aoPosicionar(): Promise<void> {
  await carregar();
  void layout.atualizarContadores();
}

async function confirmar(): Promise<void> {
  const c = comunicado.value;
  if (!c || !confirmando.value) return;
  processando.value = true;
  try {
    if (confirmando.value === 'encerrar') {
      await encerrarComunicado(c.id);
      toast.sucesso(td.encerrado);
    } else {
      await cancelarComunicado(c.id);
      toast.sucesso(td.cancelado);
    }
    confirmando.value = null;
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    processando.value = false;
  }
}

async function arquivar(arquivado: boolean): Promise<void> {
  try {
    await arquivarComunicado(id.value, arquivado);
    toast.sucesso(arquivado ? td.arquivado : td.desarquivado);
    await roteador.push({ name: 'comunicados', params: { caixa: arquivado ? 'arquivo' : 'saida' } });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarPdf(): Promise<void> {
  try {
    baixarArquivo(await baixarPdfComunicado(id.value), `comunicado-${comunicado.value?.numero ?? id.value}.pdf`);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarAnexo(anexoId: number, nome: string): Promise<void> {
  try {
    baixarArquivo(await baixarAnexoComunicado(id.value, anexoId), nome);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

watch(id, () => void carregar(), { immediate: true });
</script>

<template>
  <LayoutModulo
    :titulo="comunicado ? comunicado.assunto : tc.titulo"
    :subtitulo="comunicado ? tc.numero(comunicado.numero) : undefined"
    :migalhas="[{ rotulo: tc.titulo, para: '/comunicados' }, { rotulo: comunicado ? tc.numero(comunicado.numero) : td.migalha }]"
  >
    <template v-if="comunicado" #acoes>
      <BotaoBase v-if="privilegiado" variante="secundario" :icone="FileDown" @click="baixarPdf">{{ td.pdf }}</BotaoBase>
      <BotaoBase v-if="podeEncerrar(comunicado)" variante="perigo" :icone="StopCircle" @click="confirmando = 'encerrar'">{{ td.encerrar }}</BotaoBase>
      <MenuAcoes v-if="acoesMenu.length" :rotulo="td.acoes" :acoes="acoesMenu" />
    </template>

    <EstadoCarregando v-if="carregando && !comunicado" :linhas="8" />
    <EstadoErro v-else-if="falhou" @tentar="carregar" />
    <div v-else-if="comunicado" class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="flex min-w-0 flex-col gap-5">
        <article class="superficie p-5 sm:p-8">
          <p v-if="comunicado.comunicado_origem_id" class="mb-4 text-sm text-texto-secundario">
            <RouterLink :to="{ name: 'comunicado-detalhe', params: { id: comunicado.comunicado_origem_id } }" class="underline hover:text-primaria">
              {{ td.correcaoDe }}
            </RouterLink>
          </p>
          <!-- Conteúdo já sanitizado pela API (LAC-09). -->
          <div class="conteudo-rico text-texto" v-html="comunicado.corpo_html" />
          <section v-if="comunicado.anexos.length" class="mt-6 border-t border-borda pt-4">
            <h2 class="text-sm font-semibold text-texto">{{ td.anexos }}</h2>
            <ul class="mt-2 flex flex-wrap gap-2">
              <li v-for="a in comunicado.anexos" :key="a.id">
                <button
                  type="button"
                  class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-borda px-3 text-sm text-texto transition-colors duration-150 hover:bg-canvas focus-visible:outline-2 focus-visible:outline-primaria"
                  :aria-label="td.baixarAnexo(a.nome_original)"
                  @click="baixarAnexo(a.id, a.nome_original)"
                >
                  <Paperclip class="size-4 text-texto-secundario" aria-hidden="true" />{{ a.nome_original }}
                </button>
              </li>
            </ul>
          </section>
        </article>

        <PosicionamentoComunicado v-if="comunicado.pode_responder" :comunicado="comunicado" @registrado="aoPosicionar" />

        <section class="superficie p-5">
          <AbasSublinhadas ref="abasRef" v-model="aba" :abas="abas" :rotulo="td.rotuloAbas" />
          <div :id="abasRef?.idPainel(aba)" role="tabpanel" tabindex="0" class="pt-4 focus:outline-none">
            <template v-if="aba === 'posicionamentos'">
              <EstadoVazio v-if="!posicionamentos.length" :titulo="td.semPosicionamentos" compacto />
              <ol v-else class="flex flex-col divide-y divide-borda">
                <li v-for="p in posicionamentos" :key="p.id" class="py-3">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span class="font-medium text-texto">{{ p.autor.nome }}</span>
                    <span class="text-texto-secundario">{{ tc.posicionar.tipos[p.tipo] }}</span>
                    <span class="tabular-nums text-texto-apagado">{{ formatarDataHora(p.criado_em) }}</span>
                    <EtiquetaStatus v-if="p.fora_do_prazo" :texto="td.foraDoPrazo" tom="alerta" />
                  </div>
                  <p v-if="p.resposta_rapida" class="mt-1 text-sm text-texto">{{ p.resposta_rapida }}</p>
                  <p v-if="p.texto" class="mt-1 whitespace-pre-line text-sm text-texto">{{ p.texto }}</p>
                </li>
              </ol>
            </template>
            <template v-else-if="aba === 'historico'">
              <EstadoVazio v-if="!historico.length" :titulo="td.semHistorico" compacto />
              <ol v-else class="flex flex-col gap-3 border-l border-borda pl-4">
                <li v-for="e in historico" :key="e.id" class="text-sm">
                  <span class="font-medium text-texto">{{ tc.evento[e.tipo] }}</span>
                  <span v-if="e.ator" class="text-texto-secundario"> · {{ e.ator.nome }}</span>
                  <span class="block tabular-nums text-texto-apagado">{{ formatarDataHora(e.ocorrido_em) }}</span>
                </li>
              </ol>
            </template>
            <template v-else-if="comunicado.alcance">
              <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div v-for="m in [
                  { r: tc.alcance.total, v: comunicado.alcance.total },
                  { r: tc.alcance.lidos, v: comunicado.alcance.lidos },
                  { r: tc.alcance.respondidos, v: comunicado.alcance.respondidos },
                  { r: tc.alcance.pendentes, v: comunicado.alcance.pendentes },
                ]" :key="m.r" class="rounded-lg bg-canvas p-3">
                  <dt class="text-xs text-texto-secundario">{{ m.r }}</dt>
                  <dd class="mt-1 text-xl font-semibold tabular-nums text-texto">{{ m.v }}</dd>
                </div>
              </dl>
              <div class="mt-4 grid gap-3 sm:grid-cols-2">
                <div v-for="b in [
                  { r: tc.alcance.leitura, v: comunicado.alcance.percentual_leitura },
                  { r: tc.alcance.resposta, v: comunicado.alcance.percentual_resposta },
                ]" :key="b.r">
                  <p class="text-sm text-texto-secundario">{{ tc.alcance.percentual(b.r, b.v) }}</p>
                  <div class="mt-1 h-2 overflow-hidden rounded-full bg-canvas" role="progressbar" :aria-label="b.r" :aria-valuenow="b.v" aria-valuemin="0" aria-valuemax="100">
                    <div class="h-full rounded-full bg-primaria" :style="{ width: `${b.v}%` }" />
                  </div>
                </div>
              </div>
              <p v-if="comunicado.alcance.dispensados > 0" class="mt-3 text-xs text-texto-secundario">{{ td.dispensados(comunicado.alcance.dispensados) }}</p>
              <ul class="mt-4 flex flex-col divide-y divide-borda text-sm">
                <li v-for="d in destinatariosAlcance" :key="d.id" class="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <span class="font-medium text-texto">{{ d.usuario.nome }}</span>
                    <span class="text-texto-apagado"> · {{ tc.papel[d.papel] }}</span>
                  </span>
                  <span class="flex flex-wrap items-center gap-2 text-texto-secundario">
                    <span class="tabular-nums">{{ d.lido_em ? tc.alcance.lidoEm(formatarDataHora(d.lido_em)) : tc.alcance.naoLeu }}</span>
                    <EtiquetaStatus v-if="d.papel === 'RESPONSAVEL'" v-bind="etiquetaSituacao(d.situacao)" />
                  </span>
                </li>
              </ul>
            </template>
          </div>
        </section>
      </div>

      <PainelDetalhesComunicado :comunicado="comunicado" class="lg:sticky lg:top-4 lg:self-start" />
    </div>

    <ConfirmacaoExclusao
      :aberto="confirmando !== null"
      :titulo="confirmando === 'encerrar' ? td.encerrarTitulo : td.cancelarTitulo"
      :texto="confirmando === 'encerrar' ? td.encerrarTexto : td.cancelarTexto"
      :rotulo-confirmar="confirmando === 'encerrar' ? td.encerrar : td.cancelar"
      :carregando="processando"
      @fechar="confirmando = null"
      @confirmar="confirmar"
    />
  </LayoutModulo>
</template>
