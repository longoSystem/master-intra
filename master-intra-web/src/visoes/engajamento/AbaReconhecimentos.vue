<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Award, Plus } from 'lucide-vue-next';
import {
  LIMITE_MENSAL_RECONHECIMENTOS,
  type ReconhecimentoDto,
  type SeloPerfilDto,
} from '@master-intra/contratos';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import Avatar from '@/componentes/base/Avatar.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import { useListaPaginada } from '@/composables/useListaPaginada';
import { useMensagens } from '@/composables/useMensagens';
import { criarReconhecimento, listarReconhecimentos, listarSelosUsuario } from '@/servicos/engajamento';
import { extrairErro } from '@/servicos/erros';
import { buscarPessoasOrganograma } from '@/servicos/perfil';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

/** RF-ENG-02/03, RN-ENG-02: Reconhecimentos com valor da empresa, limite mensal (5) e selos no perfil. */
const t = useMensagens();
const tr = t.engajamento.reconhecimentos;
const auth = useAuthStore();
const toast = useToastStore();

const podeCriar = computed(() => auth.pode('ENG', 'CRIAR'));
const lista = useListaPaginada<ReconhecimentoDto>((p) => listarReconhecimentos(p));
const meusSelos = ref<SeloPerfilDto[]>([]);

const modalAberto = ref(false);
const colega = ref<PessoaEncontrada | null>(null);
const valorEmpresa = ref<string>(tr.valoresPadrao[0]);
const mensagem = ref('');
const compartilharFeed = ref(true);
const salvando = ref(false);

const competenciaAtual = computed(() => new Date().toISOString().slice(0, 7));
const usadosNoMes = computed(
  () =>
    lista.itens.value.filter(
      (r) => r.remetente.id === auth.usuario?.id && r.competencia_referencia === competenciaAtual.value,
    ).length,
);
const limiteAtingido = computed(() => usadosNoMes.value >= LIMITE_MENSAL_RECONHECIMENTOS);

async function buscarColegas(termo: string): Promise<PessoaEncontrada[]> {
  const nos = await buscarPessoasOrganograma(termo, 10);
  return nos.map((n) => ({ id: n.id, nome: n.nome, detalhe: n.cargo ?? n.departamento }));
}

async function carregarSelos(): Promise<void> {
  if (!auth.usuario) return;
  try {
    meusSelos.value = await listarSelosUsuario(auth.usuario.id);
  } catch {
    meusSelos.value = [];
  }
}

async function salvar(): Promise<void> {
  if (!colega.value || !mensagem.value.trim()) {
    toast.erro(t.comum.obrigatorio);
    return;
  }
  if (colega.value.id === auth.usuario?.id) {
    toast.erro(tr.erroProprio);
    return;
  }
  if (limiteAtingido.value) {
    toast.erro(tr.limiteAtingido);
    return;
  }
  salvando.value = true;
  try {
    await criarReconhecimento({
      destinatario_id: colega.value.id,
      valor_empresa: valorEmpresa.value,
      mensagem: mensagem.value.trim(),
      compartilhar_feed: compartilharFeed.value,
    });
    modalAberto.value = false;
    colega.value = null;
    mensagem.value = '';
    toast.sucesso(t.comum.salvo);
    await Promise.all([lista.carregar(), carregarSelos()]);
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

onMounted(() => {
  void lista.carregar();
  void carregarSelos();
});
</script>

<template>
  <section class="space-y-5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-bold text-texto">{{ t.engajamento.abas.reconhecimentos }}</h2>
        <p class="text-xs tabular-nums text-texto-secundario">
          {{ tr.limiteMensal(usadosNoMes, LIMITE_MENSAL_RECONHECIMENTOS) }}
        </p>
      </div>
      <BotaoBase
        v-if="podeCriar"
        :icone="Plus"
        :disabled="limiteAtingido"
        @click="modalAberto = true"
      >
        {{ tr.novo }}
      </BotaoBase>
    </div>

    <div v-if="meusSelos.length" class="superficie p-4">
      <h3 class="mb-2 text-sm font-bold text-texto">{{ tr.selosTitulo }}</h3>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="s in meusSelos"
          :key="s.id"
          class="inline-flex items-center gap-1.5 rounded-full bg-primaria-suave px-3 py-1 text-xs font-semibold text-primaria"
        >
          <Award class="h-3.5 w-3.5" aria-hidden="true" />
          {{ s.valor_empresa }}
        </span>
      </div>
    </div>

    <EstadoCarregando v-if="lista.carregando.value" :linhas="4" />
    <EstadoErro v-else-if="lista.erro.value" @tentar="lista.carregar" />
    <EstadoVazio v-else-if="lista.itens.value.length === 0" :titulo="tr.vazio" />

    <div v-else class="grid gap-4 md:grid-cols-2">
      <article v-for="r in lista.itens.value" :key="r.id" class="superficie space-y-3 p-5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <Avatar :nome="r.destinatario.nome" tamanho="sm" />
            <div>
              <p class="text-sm font-bold text-texto">{{ r.destinatario.nome }}</p>
              <p class="text-xs text-texto-apagado">por {{ r.remetente.nome }}</p>
            </div>
          </div>
          <span class="inline-flex items-center gap-1 rounded-full bg-primaria-suave px-2.5 py-1 text-xs font-semibold text-primaria">
            <Award class="h-3.5 w-3.5" aria-hidden="true" />
            {{ r.valor_empresa }}
          </span>
        </div>
        <p class="text-sm text-texto-secundario">{{ r.mensagem }}</p>
        <p class="text-xs tabular-nums text-texto-apagado">{{ formatarDataHora(r.criado_em) }}</p>
      </article>
    </div>

    <ModalBase :aberto="modalAberto" :titulo="tr.novo" @fechar="modalAberto = false">
      <form class="space-y-4" @submit.prevent="salvar">
        <BuscaPessoa
          v-model="colega"
          :rotulo="tr.colega"
          :buscar="buscarColegas"
          :ignorar="auth.usuario ? [auth.usuario.id] : []"
          obrigatorio
        />
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            {{ tr.valorEmpresa }} <span class="text-perigo">*</span>
          </label>
          <select
            v-model="valorEmpresa"
            class="min-h-[44px] w-full rounded-lg border border-borda bg-superficie px-3 text-sm text-texto"
          >
            <option v-for="v in tr.valoresPadrao" :key="v" :value="v">{{ v }}</option>
          </select>
        </div>
        <div>
          <label class="mb-1.5 block text-sm font-medium text-texto">
            {{ tr.mensagem }} <span class="text-perigo">*</span>
          </label>
          <textarea
            v-model="mensagem"
            rows="4"
            required
            class="w-full rounded-lg border border-borda bg-superficie p-3 text-sm text-texto focus:border-primaria focus:outline-none"
          />
        </div>
        <label class="inline-flex items-center gap-2 text-sm text-texto">
          <input v-model="compartilharFeed" type="checkbox" class="h-4 w-4 rounded border-borda text-primaria" />
          {{ tr.compartilharFeed }}
        </label>
        <div class="flex justify-end gap-2 border-t border-borda pt-4">
          <BotaoBase variante="fantasma" @click="modalAberto = false">{{ t.comum.cancelar }}</BotaoBase>
          <BotaoBase tipo="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>
    </ModalBase>
  </section>
</template>
