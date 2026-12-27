<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { EscopoContatos, type DelegacaoDto, type MeuFluxoDto } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { listarColaboradores } from '@/servicos/contatos';
import { extrairErro } from '@/servicos/erros';
import { criarDelegacao, listarDelegacoes, listarMeusFluxos, revogarDelegacao } from '@/servicos/requisicoes';
import { useToastStore } from '@/stores/toast';
import { formatarDataHora } from '@/utils/formatacao';

const toast = useToastStore();
const t = useMensagens();
const tr = t.requisicoes;

const delegacoes = ref<DelegacaoDto[]>([]);
const fluxos = ref<MeuFluxoDto[]>([]);
const carregando = ref(true);
const erro = ref<string | null>(null);

const modal = ref(false);
const delegado = ref<PessoaEncontrada | null>(null);
const fluxoId = ref('');
const inicioEm = ref<string | null>(new Date().toISOString());
const fimEm = ref<string | null>(new Date(Date.now() + 7 * 86_400_000).toISOString());
const motivo = ref('');
const salvando = ref(false);

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [d, f] = await Promise.all([listarDelegacoes(), listarMeusFluxos()]);
    delegacoes.value = d;
    fluxos.value = f;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const res = await listarColaboradores({ pagina: 1, escopo: EscopoContatos.TODOS, palavraChave: termo });
  return res.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.cargo?.nome ?? null }));
}

async function salvar(): Promise<void> {
  if (!delegado.value || !inicioEm.value || !fimEm.value) return;
  salvando.value = true;
  try {
    await criarDelegacao({
      delegado_id: delegado.value.id,
      fluxo_id: fluxoId.value ? Number(fluxoId.value) : null,
      inicio_em: inicioEm.value,
      fim_em: fimEm.value,
      motivo: motivo.value.trim() || null,
    });
    modal.value = false;
    delegado.value = null;
    motivo.value = '';
    toast.mostrar('Delegação registrada.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  } finally {
    salvando.value = false;
  }
}

async function revogar(id: number): Promise<void> {
  try {
    await revogarDelegacao(id);
    toast.mostrar('Delegação revogada.', 'sucesso');
    await carregar();
  } catch (e) {
    toast.mostrar(extrairErro(e).mensagem, 'erro');
  }
}

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="tr.delegacoes"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: tr.titulo, para: '/requisicoes' },
      { rotulo: tr.delegacoes },
    ]"
    pode-adicionar
    rotulo-adicionar="Nova delegação"
    @adicionar="modal = true"
  >
    <EstadoCarregando v-if="carregando" :linhas="4" />
    <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
    <EstadoVazio v-else-if="delegacoes.length === 0" titulo="Nenhuma delegação cadastrada.">
      <BotaoBase :icone="Plus" @click="modal = true">Nova delegação</BotaoBase>
    </EstadoVazio>

    <ul v-else class="space-y-3">
      <li v-for="item in delegacoes" :key="item.id" class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-borda bg-superficie p-4">
        <div class="space-y-1">
          <p class="font-semibold text-texto">
            {{ item.delegante.nome }} → {{ item.delegado.nome }}
          </p>
          <p class="text-xs text-texto-secundario">
            Fluxo: {{ item.fluxo?.nome ?? 'Todos os fluxos' }} ·
            <span class="numeros">{{ formatarDataHora(item.inicio_em) }} até {{ formatarDataHora(item.fim_em) }}</span>
          </p>
          <p v-if="item.motivo" class="text-xs text-texto-apagado">{{ item.motivo }}</p>
        </div>
        <div class="flex items-center gap-2">
          <span v-if="item.revogada_em" class="text-xs font-medium text-perigo">
            Revogada em {{ formatarDataHora(item.revogada_em) }}
          </span>
          <BotaoBase v-else variante="secundario" :icone="Trash2" @click="revogar(item.id)">
            Revogar
          </BotaoBase>
        </div>
      </li>
    </ul>

    <ModalBase :aberto="modal" titulo="Nova delegação" @fechar="modal = false">
      <form class="space-y-4" @submit.prevent="salvar">
        <BuscaPessoa v-model="delegado" rotulo="Delegar aprovações para" :buscar="buscarPessoas" obrigatorio />
        <CampoSelecao
          v-model="fluxoId"
          rotulo="Fluxo (opcional)"
          placeholder="Todos os fluxos"
          :opcoes="fluxos.map((f) => ({ valor: String(f.id), rotulo: f.nome }))"
        />
        <div class="grid gap-3 sm:grid-cols-2">
          <CampoData v-model="inicioEm" rotulo="Início" obrigatorio />
          <CampoData v-model="fimEm" rotulo="Fim" obrigatorio />
        </div>
        <CampoTexto v-model="motivo" rotulo="Motivo (opcional)" />
      </form>
      <template #rodape>
        <BotaoBase variante="secundario" @click="modal = false">{{ t.comum.cancelar }}</BotaoBase>
        <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
      </template>
    </ModalBase>
  </LayoutModulo>
</template>
