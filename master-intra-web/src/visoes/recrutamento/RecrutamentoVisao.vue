<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { ModuloCodigo, StatusVaga, TipoDivulgacaoVaga } from '@master-intra/contratos';
import { Briefcase, FileUser, Search } from 'lucide-vue-next';
import AbasSublinhadas, { type Aba } from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus, { type TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { useQuadroRecrutamento } from '@/composables/useQuadroRecrutamento';
import { extrairErro } from '@/servicos/erros';
import { renovarPrivacidadeCandidato } from '@/servicos/recrutamento';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarData } from '@/utils/formatacao';

type AbaRec = 'vagas' | 'minhas' | 'curriculos';

const t = useMensagens();
const auth = useAuthStore();
const toast = useToastStore();

const {
  vagas,
  minhasCandidaturas,
  candidatos,
  carregando,
  erro,
  carregarVagas,
  criarNovaVaga,
  carregarMinhasCandidaturas,
  carregarBaseCurriculos,
} = useQuadroRecrutamento();

const podeCriarVaga = computed(() => auth.pode(ModuloCodigo.REC, 'CRIAR'));
const podeGerenciar = computed(() => auth.pode(ModuloCodigo.REC, 'GERENCIAR'));
const aba = ref<AbaRec>('vagas');

const abas = computed<readonly Aba<AbaRec>[]>(() => {
  const lista: Aba<AbaRec>[] = [
    { valor: 'vagas', rotulo: t.recrutamento.abas.vagas },
    { valor: 'minhas', rotulo: t.recrutamento.abas.minhasCandidaturas },
  ];
  if (podeGerenciar.value) {
    lista.push({ valor: 'curriculos', rotulo: t.recrutamento.abas.curriculos });
  }
  return lista;
});

const buscaVaga = ref('');
const buscaCurriculo = ref('');
const modalVagaAberto = ref(false);
const vagaTitulo = ref('');
const vagaDescricao = ref('');
const vagaRequisitos = ref('');
const vagaDivulgacao = ref<TipoDivulgacaoVaga>(TipoDivulgacaoVaga.INTERNA);

function tomVaga(status: StatusVaga): TomStatus {
  if (status === StatusVaga.ABERTA) return 'sucesso';
  if (status === StatusVaga.PAUSADA) return 'alerta';
  if (status === StatusVaga.CANCELADA) return 'perigo';
  return 'neutro';
}

async function salvarVaga(): Promise<void> {
  if (!vagaTitulo.value.trim() || !vagaDescricao.value.trim()) return;
  try {
    await criarNovaVaga({
      titulo: vagaTitulo.value.trim(),
      descricao_html: vagaDescricao.value.trim(),
      requisitos_html: vagaRequisitos.value.trim() || null,
      tipo_divulgacao: vagaDivulgacao.value,
    });
    modalVagaAberto.value = false;
    vagaTitulo.value = '';
    vagaDescricao.value = '';
    vagaRequisitos.value = '';
    toast.sucesso('Vaga publicada.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

async function renovarAceite(id: number): Promise<void> {
  try {
    await renovarPrivacidadeCandidato(id);
    await carregarBaseCurriculos(buscaCurriculo.value);
    toast.sucesso('Aceite de privacidade renovado por 12 meses.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}

onMounted(async () => {
  await Promise.all([carregarVagas(), carregarMinhasCandidaturas()]);
  if (podeGerenciar.value) await carregarBaseCurriculos();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.recrutamento.titulo"
    :subtitulo="t.recrutamento.subtitulo"
    :migalhas="[{ rotulo: t.layout.inicio, para: '/' }, { rotulo: t.recrutamento.titulo }]"
    :pode-adicionar="podeCriarVaga"
    :rotulo-adicionar="t.recrutamento.vaga.nova"
    @adicionar="modalVagaAberto = true"
  >
    <AbasSublinhadas v-model="aba" :abas="abas" :rotulo="t.recrutamento.titulo" />

    <section v-if="aba === 'vagas'" class="mt-5 space-y-4">
      <form class="flex gap-2" @submit.prevent="carregarVagas(buscaVaga)">
        <CampoTexto v-model="buscaVaga" :rotulo="t.comum.buscar" class="flex-1" />
        <div class="flex items-end">
          <BotaoBase tipo="submit" variante="secundario" :icone="Search">{{ t.comum.buscar }}</BotaoBase>
        </div>
      </form>

      <EstadoCarregando v-if="carregando" :linhas="4" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregarVagas(buscaVaga)" />
      <EstadoVazio v-else-if="vagas.length === 0" :icone="Briefcase" :titulo="t.recrutamento.vazioVagas" />

      <ul v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="v in vagas" :key="v.id">
          <RouterLink
            :to="`/recrutamento/vagas/${v.id}`"
            class="flex h-full flex-col justify-between gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[border-color] duration-150 hover:border-primaria"
          >
            <div>
              <div class="flex items-start justify-between gap-2">
                <h2 class="text-base font-bold text-texto">{{ v.titulo }}</h2>
                <EtiquetaStatus :texto="v.status" :tom="tomVaga(v.status)" />
              </div>
              <p class="mt-1 text-xs text-texto-apagado">{{ v.tipo_divulgacao }}</p>
            </div>
            <p class="text-xs tabular-nums text-texto-secundario">Publicada em {{ formatarData(v.publicada_em ?? v.criado_em) }}</p>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'minhas'" class="mt-5 space-y-3">
      <p class="rounded-xl border border-borda bg-canvas px-4 py-3 text-xs text-texto-secundario">
        {{ t.recrutamento.vaga.avisoSigilo }}
      </p>
      <EstadoVazio v-if="minhasCandidaturas.length === 0" :icone="FileUser" :titulo="t.recrutamento.vazioCandidaturas" />
      <ul v-else class="space-y-2">
        <li
          v-for="cand in minhasCandidaturas"
          :key="cand.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <RouterLink :to="`/recrutamento/vagas/${cand.vaga_id}`" class="text-sm font-semibold text-primaria hover:underline">
              Vaga #{{ cand.vaga_id }}
            </RouterLink>
            <p class="text-xs text-texto-secundario">Etapa atual: {{ cand.etapa_nome }}</p>
          </div>
          <EtiquetaStatus :texto="cand.status" :tom="cand.status === 'APROVADA' ? 'sucesso' : cand.status === 'REPROVADA' ? 'perigo' : 'info'" />
        </li>
      </ul>
    </section>

    <section v-else-if="aba === 'curriculos'" class="mt-5 space-y-4">
      <form class="flex gap-2" @submit.prevent="carregarBaseCurriculos(buscaCurriculo)">
        <CampoTexto v-model="buscaCurriculo" :rotulo="t.recrutamento.curriculos.buscar" class="flex-1" />
        <div class="flex items-end">
          <BotaoBase tipo="submit" variante="secundario" :icone="Search">{{ t.comum.buscar }}</BotaoBase>
        </div>
      </form>
      <EstadoVazio v-if="candidatos.length === 0" :icone="FileUser" :titulo="t.recrutamento.curriculos.vazio" />
      <ul v-else class="space-y-2">
        <li
          v-for="c in candidatos"
          :key="c.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-4"
        >
          <div>
            <p class="text-sm font-semibold text-texto">{{ c.nome }}</p>
            <p class="text-xs text-texto-secundario">{{ c.email }} · Eliminação em {{ formatarData(c.eliminar_em) }}</p>
          </div>
          <BotaoBase size="sm" variante="secundario" @click="renovarAceite(c.id)">
            {{ t.recrutamento.curriculos.renovarPrivacidade }}
          </BotaoBase>
        </li>
      </ul>
    </section>

    <ModalBase :aberto="modalVagaAberto" :titulo="t.recrutamento.vaga.nova" @fechar="modalVagaAberto = false">
      <form class="space-y-4" @submit.prevent="salvarVaga">
        <CampoTexto v-model="vagaTitulo" :rotulo="t.recrutamento.vaga.titulo" obrigatorio />
        <CampoSelecao
          v-model="vagaDivulgacao"
          :rotulo="t.recrutamento.vaga.divulgacao"
          obrigatorio
          :opcoes="[
            { valor: TipoDivulgacaoVaga.INTERNA, rotulo: 'Interna' },
            { valor: TipoDivulgacaoVaga.EXTERNA, rotulo: 'Externa (Trabalhe Conosco)' },
            { valor: TipoDivulgacaoVaga.AMBAS, rotulo: 'Interna e externa' },
          ]"
        />
        <CampoAreaTexto v-model="vagaDescricao" :rotulo="t.recrutamento.vaga.descricao" obrigatorio :linhas="4" />
        <CampoAreaTexto v-model="vagaRequisitos" :rotulo="t.recrutamento.vaga.requisitos" :linhas="3" />
        <div class="flex justify-end gap-2">
          <BotaoBase variante="fantasma" @click="modalVagaAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </LayoutModulo>
</template>
