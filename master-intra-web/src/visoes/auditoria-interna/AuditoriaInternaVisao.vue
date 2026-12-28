<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ModuloCodigo, StatusAuditoriaInterna, type PerguntaChecklistEntrada } from '@master-intra/contratos';
import { ClipboardCheck, ClipboardList, Plus, Trash2 } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useAuditoriaInterna } from '@/composables/useAuditoriaInterna';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataCivil } from '@/utils/formatacao';

type AbaAud = 'auditorias' | 'planos' | 'modelos';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  planos,
  modelos,
  auditorias,
  carregando,
  erro,
  carregarVisaoGeral,
  criarPlano,
  criarModelo,
  agendarAuditoria,
} = useAuditoriaInterna();

const podeGerenciar = computed(() => auth.pode(ModuloCodigo.AUD, 'GERENCIAR'));
const aba = ref<AbaAud>('auditorias');

const abas = computed<readonly Aba<AbaAud>[]>(() => [
  { valor: 'auditorias', rotulo: t.auditoriaInterna.abas.auditorias },
  { valor: 'planos', rotulo: t.auditoriaInterna.abas.planos },
  { valor: 'modelos', rotulo: t.auditoriaInterna.abas.modelos },
]);

const modalAuditoriaAberto = ref(false);
const audTitulo = ref('');
const audModeloId = ref('');
const audPlanoId = ref('');
const audDepartamentoId = ref(1);
const audAuditorId = ref(1);
const audDataPrevista = ref('2026-12-30');

const modalPlanoAberto = ref(false);
const planoTitulo = ref('');
const planoAno = ref(2026);
const planoObjetivo = ref('');

const modalModeloAberto = ref(false);
const modeloNome = ref('');
const modeloDescricao = ref('');
const modeloPerguntas = ref<PerguntaChecklistEntrada[]>([{ texto: '', peso: 1, ordem: 1 }]);

function adicionarPergunta(): void {
  modeloPerguntas.value = [
    ...modeloPerguntas.value,
    { texto: '', peso: 1, ordem: modeloPerguntas.value.length + 1 },
  ];
}

function removerPergunta(idx: number): void {
  if (modeloPerguntas.value.length <= 1) return;
  modeloPerguntas.value = modeloPerguntas.value.filter((_, i) => i !== idx);
}

async function salvarAuditoria(): Promise<void> {
  if (!audTitulo.value.trim() || !audModeloId.value) return;
  try {
    await agendarAuditoria({
      titulo: audTitulo.value.trim(),
      modelo_id: Number(audModeloId.value),
      plano_id: audPlanoId.value ? Number(audPlanoId.value) : null,
      departamento_id: audDepartamentoId.value,
      auditor_id: audAuditorId.value,
      data_prevista: audDataPrevista.value,
    });
    modalAuditoriaAberto.value = false;
    audTitulo.value = '';
    toast.sucesso('Auditoria agendada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarPlano(): Promise<void> {
  if (!planoTitulo.value.trim()) return;
  try {
    await criarPlano({
      titulo: planoTitulo.value.trim(),
      ano: planoAno.value,
      objetivo: planoObjetivo.value.trim() || null,
    });
    modalPlanoAberto.value = false;
    planoTitulo.value = '';
    planoObjetivo.value = '';
    toast.sucesso('Plano de auditoria criado.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function salvarModelo(): Promise<void> {
  const validas = modeloPerguntas.value.filter((p) => p.texto.trim().length >= 3);
  if (!modeloNome.value.trim() || validas.length === 0) return;
  try {
    await criarModelo({
      nome: modeloNome.value.trim(),
      descricao: modeloDescricao.value.trim() || null,
      ativo: true,
      perguntas: validas.map((p, idx) => ({ texto: p.texto.trim(), peso: p.peso, ordem: idx + 1 })),
    });
    modalModeloAberto.value = false;
    modeloNome.value = '';
    modeloDescricao.value = '';
    modeloPerguntas.value = [{ texto: '', peso: 1, ordem: 1 }];
    toast.sucesso('Modelo de checklist salvo.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(() => {
  void carregarVisaoGeral();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.auditoriaInterna.titulo"
    :subtitulo="t.auditoriaInterna.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.auditoriaInterna.titulo }]"
    :pode-adicionar="podeGerenciar"
    :rotulo-adicionar="t.auditoriaInterna.novaAuditoria"
    @adicionar="modalAuditoriaAberto = true"
  >
    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.auditoriaInterna.titulo" />

    <section v-if="aba === 'auditorias'" class="mt-5 space-y-3">
      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarVisaoGeral" />
      <EstadoVazio v-else-if="auditorias.length === 0" :icone="ClipboardCheck" :titulo="t.auditoriaInterna.vazio" />

      <ul v-else class="space-y-2">
        <li v-for="a in auditorias" :key="a.id">
          <RouterLink
            :to="`/auditoria/${a.id}`"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[border-color] duration-150 hover:border-primaria"
          >
            <div>
              <p class="text-sm font-bold text-texto">{{ a.titulo }}</p>
              <p class="text-xs text-texto-secundario">
                {{ a.departamento_nome }} · Auditor: {{ a.auditor_nome }} · Prevista: {{ formatarDataCivil(a.data_prevista) }}
              </p>
            </div>
            <div class="flex items-center gap-2">
              <span v-if="a.nota_final !== null" class="text-sm font-bold tabular-nums text-primaria">{{ a.nota_final }}%</span>
              <EtiquetaStatus
                :texto="a.status"
                :tom="a.status === StatusAuditoriaInterna.CONCLUIDA ? 'sucesso' : a.status === StatusAuditoriaInterna.CANCELADA ? 'perigo' : 'info'"
              />
            </div>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'planos'" class="mt-5 space-y-3">
      <div v-if="podeGerenciar" class="flex justify-end">
        <BotaoBase :icone="Plus" @click="modalPlanoAberto = true">{{ t.auditoriaInterna.novoPlano }}</BotaoBase>
      </div>
      <ul class="space-y-2">
        <li v-for="p in planos" :key="p.id" class="flex items-center justify-between rounded-xl border border-borda bg-superficie p-4">
          <div>
            <p class="text-sm font-bold text-texto">{{ p.titulo }} ({{ p.ano }})</p>
            <p v-if="p.objetivo" class="text-xs text-texto-secundario">{{ p.objetivo }}</p>
          </div>
          <EtiquetaStatus :texto="p.status" tom="info" />
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'modelos'" class="mt-5 space-y-3">
      <div v-if="podeGerenciar" class="flex justify-end">
        <BotaoBase :icone="Plus" @click="modalModeloAberto = true">{{ t.auditoriaInterna.novoModelo }}</BotaoBase>
      </div>
      <EstadoVazio v-if="modelos.length === 0" :icone="ClipboardList" titulo="Nenhum modelo de checklist cadastrado." />
      <ul v-else class="space-y-2">
        <li v-for="m in modelos" :key="m.id" class="rounded-xl border border-borda bg-superficie p-4">
          <div class="flex items-center justify-between">
            <p class="text-sm font-bold text-texto">{{ m.nome }}</p>
            <span class="text-xs tabular-nums text-texto-apagado">{{ m.perguntas.length }} perguntas</span>
          </div>
          <p v-if="m.descricao" class="mt-1 text-xs text-texto-secundario">{{ m.descricao }}</p>
        </li>
      </ul>
    </section>

    <ModalBase :aberto="modalAuditoriaAberto" :titulo="t.auditoriaInterna.novaAuditoria" @fechar="modalAuditoriaAberto = false">
      <form class="space-y-4" @submit.prevent="salvarAuditoria">
        <CampoTexto v-model="audTitulo" rotulo="Título da auditoria" obrigatorio />
        <CampoSelecao
          v-model="audModeloId"
          rotulo="Modelo de checklist"
          obrigatorio
          :opcoes="modelos.map((m) => ({ valor: String(m.id), rotulo: m.nome }))"
        />
        <CampoSelecao
          v-model="audPlanoId"
          rotulo="Plano anual (opcional)"
          :opcoes="[{ valor: '', rotulo: 'Sem plano' }, ...planos.map((p) => ({ valor: String(p.id), rotulo: p.titulo }))]"
        />
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoNumero v-model="audDepartamentoId" rotulo="ID do departamento" :min="1" />
          <CampoNumero v-model="audAuditorId" rotulo="ID do auditor" :min="1" />
        </div>
        <CampoDataCivil v-model="audDataPrevista" rotulo="Data prevista" obrigatorio />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalAuditoriaAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalPlanoAberto" :titulo="t.auditoriaInterna.novoPlano" @fechar="modalPlanoAberto = false">
      <form class="space-y-4" @submit.prevent="salvarPlano">
        <CampoTexto v-model="planoTitulo" rotulo="Título do plano" obrigatorio />
        <CampoNumero v-model="planoAno" rotulo="Ano" :min="2000" :max="2100" />
        <CampoAreaTexto v-model="planoObjetivo" rotulo="Objetivo" :linhas="3" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalPlanoAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>

    <ModalBase :aberto="modalModeloAberto" :titulo="t.auditoriaInterna.novoModelo" largura="lg" @fechar="modalModeloAberto = false">
      <form class="space-y-4" @submit.prevent="salvarModelo">
        <CampoTexto v-model="modeloNome" :rotulo="t.auditoriaInterna.checklist.nome" obrigatorio />
        <CampoAreaTexto v-model="modeloDescricao" :rotulo="t.auditoriaInterna.checklist.descricao" :linhas="2" />
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-sm font-semibold text-texto">{{ t.auditoriaInterna.checklist.perguntas }}</span>
            <BotaoBase tamanho="sm" variante="secundario" :icone="Plus" @click="adicionarPergunta">
              {{ t.auditoriaInterna.checklist.adicionarPergunta }}
            </BotaoBase>
          </div>
          <div
            v-for="(p, idx) in modeloPerguntas"
            :key="idx"
            class="grid items-end gap-2 rounded-lg bg-canvas p-3 sm:grid-cols-[1fr_90px_auto]"
          >
            <CampoTexto v-model="p.texto" :rotulo="t.auditoriaInterna.checklist.perguntaTexto" obrigatorio />
            <CampoNumero v-model="p.peso" :rotulo="t.auditoriaInterna.checklist.peso" :min="1" :max="100" />
            <BotaoBase
              v-if="modeloPerguntas.length > 1"
              tamanho="sm"
              variante="fantasma"
              :icone="Trash2"
              aria-label="Remover pergunta"
              @click="removerPergunta(idx)"
            />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalModeloAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
