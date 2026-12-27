<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  CheckSquare,
  Clock,
  Download,
  Edit3,
  MessageSquare,
  Paperclip,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-vue-next';
import {
  SituacaoTarefa,
  type AnexoDto,
  type AreaTarefaDto,
  type ComentarioTarefaDto,
  type RegistroHorasDto,
  type TarefaDetalheDto,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ConfirmacaoExclusao from '@/componentes/base/ConfirmacaoExclusao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { COLUNAS_KANBAN, formatarMinutosDuracao } from '@/composables/useTarefas';
import { extrairErro } from '@/servicos/erros';
import {
  anexarEmTarefa,
  assumirTarefa,
  baixarAnexoTarefa,
  buscarTarefa,
  comentarTarefa,
  excluirChecklist,
  excluirHorasTarefa,
  excluirSubtarefa,
  excluirTarefa,
  listarAreasTarefa,
  listarComentariosTarefa,
  listarHorasTarefa,
  moverTarefa,
  registrarHorasTarefa,
  removerAnexoTarefa,
  salvarChecklist,
  salvarSubtarefa,
} from '@/servicos/tarefas';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil, formatarDataHora, formatarTamanhoArquivo } from '@/utils/formatacao';
import ModalTarefa from '@/visoes/tarefas/ModalTarefa.vue';

const route = useRoute();
const router = useRouter();
const toast = useToastStore();
const t = useMensagens();
const tt = t.tarefas;

const tarefaId = computed(() => Number(route.params['id']));
const tarefa = ref<TarefaDetalheDto | null>(null);
const areas = ref<AreaTarefaDto[]>([]);
const comentarios = ref<ComentarioTarefaDto[]>([]);
const horas = ref<RegistroHorasDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const modalEditar = ref(false);
const confirmandoExclusao = ref(false);
const excluindo = ref(false);

const novaSubtarefa = ref('');
const novoChecklistTitulo = ref('');
const novoItemChecklist = ref<Record<number, string>>({});
const dataHoras = ref(new Date().toISOString().slice(0, 10));
const minutosHoras = ref<number | null>(60);
const descHoras = ref('');
const novoComentario = ref('');
const novosAnexos = ref<AnexoDto[]>([]);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [det, listaAreas, listaCom, listaHrs] = await Promise.all([
      buscarTarefa(tarefaId.value),
      listarAreasTarefa({ pagina: 1, por_pagina: 50 }),
      listarComentariosTarefa(tarefaId.value),
      listarHorasTarefa(tarefaId.value),
    ]);
    tarefa.value = det;
    areas.value = listaAreas.itens;
    comentarios.value = listaCom.itens;
    horas.value = listaHrs;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function aoMoverSituacao(evento: Event): Promise<void> {
  const situacao = (evento.target as HTMLSelectElement).value as SituacaoTarefa;
  if (!tarefa.value || !situacao) return;
  try {
    tarefa.value = await moverTarefa(tarefa.value.id, { situacao });
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoAssumir(): Promise<void> {
  if (!tarefa.value) return;
  try {
    tarefa.value = await assumirTarefa(tarefa.value.id);
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoAdicionarSubtarefa(): Promise<void> {
  if (!tarefa.value || !novaSubtarefa.value.trim()) return;
  try {
    tarefa.value = await salvarSubtarefa(tarefa.value.id, null, {
      titulo: novaSubtarefa.value.trim(),
      responsavel_id: null,
      concluida: false,
    });
    novaSubtarefa.value = '';
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function alternarSubtarefa(id: number, titulo: string, responsavelId: number | null, concluida: boolean): Promise<void> {
  if (!tarefa.value) return;
  try {
    tarefa.value = await salvarSubtarefa(tarefa.value.id, id, {
      titulo,
      responsavel_id: responsavelId,
      concluida,
    });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerSub(id: number): Promise<void> {
  if (!tarefa.value) return;
  try {
    await excluirSubtarefa(tarefa.value.id, id);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoCriarChecklist(): Promise<void> {
  if (!tarefa.value || !novoChecklistTitulo.value.trim()) return;
  try {
    tarefa.value = await salvarChecklist(tarefa.value.id, null, {
      titulo: novoChecklistTitulo.value.trim(),
      itens: [],
    });
    novoChecklistTitulo.value = '';
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function adicionarItemChecklist(checklistId: number): Promise<void> {
  if (!tarefa.value) return;
  const texto = (novoItemChecklist.value[checklistId] ?? '').trim();
  if (!texto) return;
  const cl = tarefa.value.checklists.find((c) => c.id === checklistId);
  if (!cl) return;
  try {
    tarefa.value = await salvarChecklist(tarefa.value.id, checklistId, {
      titulo: cl.titulo,
      itens: [
        ...cl.itens.map((i) => ({ id: i.id, texto: i.texto, concluido: i.concluido_em !== null })),
        { texto, concluido: false },
      ],
    });
    novoItemChecklist.value[checklistId] = '';
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function alternarItemChecklist(checklistId: number, itemId: number): Promise<void> {
  if (!tarefa.value) return;
  const cl = tarefa.value.checklists.find((c) => c.id === checklistId);
  if (!cl) return;
  try {
    tarefa.value = await salvarChecklist(tarefa.value.id, checklistId, {
      titulo: cl.titulo,
      itens: cl.itens.map((i) => ({
        id: i.id,
        texto: i.texto,
        concluido: i.id === itemId ? i.concluido_em === null : i.concluido_em !== null,
      })),
    });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function removerChecklist(checklistId: number): Promise<void> {
  if (!tarefa.value) return;
  try {
    await excluirChecklist(tarefa.value.id, checklistId);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoRegistrarHoras(): Promise<void> {
  if (!tarefa.value) return;
  const mins = minutosHoras.value ?? 0;
  if (!dataHoras.value || Number.isNaN(mins) || mins < 1) return;
  try {
    await registrarHorasTarefa(tarefa.value.id, {
      data: dataHoras.value,
      minutos: mins,
      descricao: descHoras.value.trim() || null,
    });
    descHoras.value = '';
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoExcluirHoras(itemId: number): Promise<void> {
  if (!tarefa.value) return;
  try {
    await excluirHorasTarefa(tarefa.value.id, itemId);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoComentar(): Promise<void> {
  if (!tarefa.value || !novoComentario.value.trim()) return;
  try {
    const c = await comentarTarefa(tarefa.value.id, novoComentario.value.trim());
    comentarios.value = [c, ...comentarios.value];
    novoComentario.value = '';
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoAnexar(): Promise<void> {
  if (!tarefa.value || novosAnexos.value.length === 0) return;
  try {
    tarefa.value = await anexarEmTarefa(
      tarefa.value.id,
      novosAnexos.value.map((a) => a.id),
    );
    novosAnexos.value = [];
    toast.sucesso(t.comum.salvo);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function baixarAnexo(itemId: number, nome: string): Promise<void> {
  if (!tarefa.value) return;
  try {
    const blob = await baixarAnexoTarefa(tarefa.value.id, itemId);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoRemoverAnexo(itemId: number): Promise<void> {
  if (!tarefa.value) return;
  try {
    await removerAnexoTarefa(tarefa.value.id, itemId);
    await carregar();
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function aoExcluirTarefa(): Promise<void> {
  if (!tarefa.value) return;
  excluindo.value = true;
  try {
    await excluirTarefa(tarefa.value.id);
    toast.sucesso(t.comum.salvo);
    await router.push('/tarefas');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    excluindo.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <LayoutModulo
    :titulo="tarefa?.titulo ?? tt.titulo"
    :migalhas="[{ rotulo: tt.titulo, para: '/tarefas' }, { rotulo: tarefa?.titulo ?? 'Detalhe' }]"
  >
    <template #acoes>
      <template v-if="tarefa">
        <BotaoBase v-if="tarefa.pode_assumir" variacao="secundario" :icone="UserCheck" @click="aoAssumir">
          {{ tt.assumir }}
        </BotaoBase>
        <BotaoBase v-if="tarefa.pode_editar" variacao="secundario" :icone="Edit3" @click="modalEditar = true">
          {{ t.comum.editar }}
        </BotaoBase>
        <BotaoBase v-if="tarefa.pode_editar" variacao="perigo" :icone="Trash2" @click="confirmandoExclusao = true">
          {{ t.comum.excluir }}
        </BotaoBase>
      </template>
    </template>

    <EstadoCarregando v-if="carregando" />
    <EstadoErro v-else-if="erro || !tarefa" @tentar="carregar" />
    <div v-else class="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <div class="flex flex-col gap-5 lg:col-span-2">
        <!-- Descrição -->
        <section class="superficie p-5">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <EtiquetaStatus :texto="tt.situacoes[tarefa.situacao]" tom="info" />
            <EtiquetaStatus :texto="tt.prioridades[tarefa.prioridade]" :tom="tarefa.prioridade === 'URGENTE' ? 'perigo' : 'alerta'" />
            <EtiquetaStatus v-if="tarefa.vencida" :texto="tt.vencida" tom="perigo" />
          </div>
          <div v-if="tarefa.descricao_html" class="prose prose-sm max-w-none text-texto" v-html="tarefa.descricao_html" />
          <p v-else class="text-sm text-texto-apagado">Sem descrição detalhada.</p>
        </section>

        <!-- Subtarefas -->
        <section class="superficie p-5">
          <h2 class="mb-3 flex items-center gap-2 text-base font-semibold text-texto">
            <CheckSquare class="h-4 w-4 text-primaria" aria-hidden="true" />
            {{ tt.subtarefas }}
          </h2>
          <ul v-if="tarefa.subtarefas.length > 0" class="mb-3 divide-y divide-borda">
            <li v-for="sub in tarefa.subtarefas" :key="sub.id" class="flex items-center justify-between gap-2 py-2">
              <label class="flex items-center gap-2 text-sm text-texto">
                <input
                  type="checkbox"
                  :checked="sub.concluida_em !== null"
                  :disabled="!tarefa.pode_executar"
                  class="h-4 w-4 rounded border-borda text-primaria"
                  @change="alternarSubtarefa(sub.id, sub.titulo, sub.responsavel?.id ?? null, ($event.target as HTMLInputElement).checked)"
                />
                <span :class="{ 'line-through text-texto-apagado': sub.concluida_em !== null }">{{ sub.titulo }}</span>
              </label>
              <button
                v-if="tarefa.pode_editar"
                type="button"
                class="text-texto-apagado hover:text-perigo"
                aria-label="Excluir subtarefa"
                @click="removerSub(sub.id)"
              >
                <Trash2 class="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <form v-if="tarefa.pode_executar" class="flex gap-2" @submit.prevent="aoAdicionarSubtarefa">
            <CampoTexto v-model="novaSubtarefa" rotulo="Nova subtarefa" ocultar-rotulo placeholder="Adicionar subtarefa…" class="flex-1" />
            <BotaoBase tipo="submit" :icone="Plus">{{ t.comum.adicionar }}</BotaoBase>
          </form>
        </section>

        <!-- Checklists -->
        <section class="superficie p-5">
          <h2 class="mb-3 text-base font-semibold text-texto">{{ tt.checklists }}</h2>
          <div class="flex flex-col gap-4">
            <div v-for="cl in tarefa.checklists" :key="cl.id" class="rounded-lg border border-borda bg-canvas p-3">
              <div class="mb-2 flex items-center justify-between">
                <h3 class="text-sm font-semibold text-texto">{{ cl.titulo }}</h3>
                <button v-if="tarefa.pode_editar" type="button" class="text-xs text-perigo hover:underline" @click="removerChecklist(cl.id)">
                  {{ t.comum.excluir }}
                </button>
              </div>
              <ul class="mb-2 flex flex-col gap-1.5">
                <li v-for="item in cl.itens" :key="item.id">
                  <label class="flex items-center gap-2 text-sm text-texto">
                    <input
                      type="checkbox"
                      :checked="item.concluido_em !== null"
                      :disabled="!tarefa.pode_executar"
                      class="h-4 w-4 rounded border-borda text-primaria"
                      @change="alternarItemChecklist(cl.id, item.id)"
                    />
                    <span :class="{ 'line-through text-texto-apagado': item.concluido_em !== null }">{{ item.texto }}</span>
                  </label>
                </li>
              </ul>
              <form v-if="tarefa.pode_executar" class="flex gap-2" @submit.prevent="adicionarItemChecklist(cl.id)">
                <input
                  v-model="novoItemChecklist[cl.id]"
                  type="text"
                  placeholder="Novo item…"
                  class="h-9 flex-1 rounded-lg border border-borda bg-superficie px-3 text-sm text-texto"
                />
                <BotaoBase tipo="submit" variacao="secundario">{{ t.comum.adicionar }}</BotaoBase>
              </form>
            </div>
            <form v-if="tarefa.pode_executar" class="flex gap-2" @submit.prevent="aoCriarChecklist">
              <CampoTexto v-model="novoChecklistTitulo" rotulo="Novo checklist" ocultar-rotulo placeholder="Título do checklist…" class="flex-1" />
              <BotaoBase tipo="submit" variacao="secundario" :icone="Plus">Criar checklist</BotaoBase>
            </form>
          </div>
        </section>

        <!-- Apontamento de horas -->
        <section class="superficie p-5">
          <h2 class="mb-3 flex items-center gap-2 text-base font-semibold text-texto">
            <Clock class="h-4 w-4 text-primaria" aria-hidden="true" />
            {{ tt.horas }} ({{ formatarMinutosDuracao(tarefa.minutos_executados) }})
          </h2>
          <ul v-if="horas.length > 0" class="mb-4 divide-y divide-borda">
            <li v-for="h in horas" :key="h.id" class="flex items-center justify-between gap-2 py-2 text-sm">
              <div>
                <span class="font-medium text-texto">{{ h.usuario.nome }}</span>
                <span class="numeros ml-2 text-xs text-texto-apagado">{{ formatarDataCivil(h.data) }}</span>
                <p v-if="h.descricao" class="text-xs text-texto-secundario">{{ h.descricao }}</p>
              </div>
              <div class="flex items-center gap-2">
                <span class="numeros font-semibold text-texto">{{ formatarMinutosDuracao(h.minutos) }}</span>
                <button type="button" class="text-texto-apagado hover:text-perigo" aria-label="Excluir registro de horas" @click="aoExcluirHoras(h.id)">
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          </ul>
          <form v-if="tarefa.pode_executar" class="grid grid-cols-1 gap-2 sm:grid-cols-4" @submit.prevent="aoRegistrarHoras">
            <CampoDataCivil v-model="dataHoras" rotulo="Data" />
            <CampoNumero v-model="minutosHoras" rotulo="Minutos" :minimo="1" :maximo="1440" />
            <CampoTexto v-model="descHoras" rotulo="Descrição" placeholder="O que foi feito?" />
            <div class="flex items-end">
              <BotaoBase tipo="submit" class="w-full">Registrar</BotaoBase>
            </div>
          </form>
        </section>

        <!-- Comentários -->
        <section class="superficie p-5">
          <h2 class="mb-3 flex items-center gap-2 text-base font-semibold text-texto">
            <MessageSquare class="h-4 w-4 text-primaria" aria-hidden="true" />
            {{ tt.comentarios }}
          </h2>
          <form class="mb-4 flex gap-2" @submit.prevent="aoComentar">
            <CampoTexto v-model="novoComentario" rotulo="Comentário" ocultar-rotulo placeholder="Escreva um comentário…" class="flex-1" />
            <BotaoBase tipo="submit">{{ t.comum.enviar }}</BotaoBase>
          </form>
          <ul class="divide-y divide-borda">
            <li v-for="c in comentarios" :key="c.id" class="py-3 text-sm">
              <div class="flex items-center justify-between">
                <span class="font-medium text-texto">{{ c.autor.nome }}</span>
                <span class="numeros text-xs text-texto-apagado">{{ formatarDataHora(c.criado_em) }}</span>
              </div>
              <p class="mt-1 text-texto-secundario">{{ c.texto }}</p>
            </li>
          </ul>
        </section>
      </div>

      <!-- Barra lateral de propriedades e anexos -->
      <aside class="flex flex-col gap-5">
        <section class="superficie flex flex-col gap-3 p-5">
          <h2 class="text-sm font-semibold text-texto">Propriedades</h2>
          <div v-if="tarefa.pode_executar">
            <label for="select-situacao-tarefa" class="mb-1 block text-xs text-texto-apagado">Situação</label>
            <select
              id="select-situacao-tarefa"
              :value="tarefa.situacao"
              class="h-10 w-full rounded-lg border border-borda bg-canvas px-3 text-sm text-texto"
              @change="aoMoverSituacao"
            >
              <option v-for="s in COLUNAS_KANBAN" :key="s" :value="s">{{ tt.situacoes[s] }}</option>
            </select>
          </div>
          <dl class="grid grid-cols-1 gap-2.5 text-sm">
            <div>
              <dt class="text-xs text-texto-apagado">Área / Projeto</dt>
              <dd class="font-medium text-texto">{{ tarefa.area?.nome ?? '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Responsável</dt>
              <dd class="font-medium text-texto">{{ tarefa.responsavel?.nome ?? tt.naoAtribuidas }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Criador</dt>
              <dd class="text-texto-secundario">{{ tarefa.criador.nome }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Data de entrega</dt>
              <dd class="numeros text-texto">{{ tarefa.entrega_em ? formatarDataCivil(tarefa.entrega_em) : '—' }}</dd>
            </div>
            <div>
              <dt class="text-xs text-texto-apagado">Estimativa / Executado</dt>
              <dd class="numeros text-texto">
                {{ tarefa.estimativa_minutos ? formatarMinutosDuracao(tarefa.estimativa_minutos) : '—' }} /
                {{ formatarMinutosDuracao(tarefa.minutos_executados) }}
              </dd>
            </div>
          </dl>
        </section>

        <section class="superficie flex flex-col gap-3 p-5">
          <h2 class="flex items-center gap-2 text-sm font-semibold text-texto">
            <Paperclip class="h-4 w-4 text-primaria" aria-hidden="true" />
            {{ tt.anexos }}
          </h2>
          <p v-if="tarefa.bloquear_anexos" class="text-xs text-texto-apagado">{{ tt.anexosBloqueados }}</p>
          <ul v-if="tarefa.anexos.length > 0" class="divide-y divide-borda">
            <li v-for="anexo in tarefa.anexos" :key="anexo.id" class="flex items-center justify-between gap-2 py-2 text-xs">
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium text-texto">{{ anexo.nome }}</p>
                <p class="numeros text-texto-apagado">{{ formatarTamanhoArquivo(anexo.tamanho_bytes) }}</p>
              </div>
              <div class="flex items-center gap-1">
                <button type="button" class="rounded p-1 text-primaria hover:bg-canvas" aria-label="Baixar anexo" @click="baixarAnexo(anexo.id, anexo.nome)">
                  <Download class="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  v-if="tarefa.pode_editar"
                  type="button"
                  class="rounded p-1 text-texto-apagado hover:text-perigo"
                  aria-label="Remover anexo"
                  @click="aoRemoverAnexo(anexo.id)"
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          </ul>
          <template v-if="!tarefa.bloquear_anexos && tarefa.pode_executar">
            <UploadAnexos v-model="novosAnexos" :maximo="5" />
            <BotaoBase v-if="novosAnexos.length > 0" variacao="secundario" @click="aoAnexar">Salvar anexos</BotaoBase>
          </template>
        </section>
      </aside>
    </div>

    <ModalTarefa v-model:aberto="modalEditar" :areas="areas" :tarefa="tarefa" @salvo="carregar()" />
    <ConfirmacaoExclusao v-model:aberto="confirmandoExclusao" :carregando="excluindo" @confirmar="aoExcluirTarefa" />
  </LayoutModulo>
</template>
