<script setup lang="ts">
import { ref, watch } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { Visibilidade, type RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { salvarCampanha } from '@/servicos/ideias';
import { extrairErro } from '@/servicos/erros';
import { listarColaboradores } from '@/servicos/contatos';

const props = defineProps<{ aberto: boolean }>();
const emit = defineEmits<{ fechar: []; salvo: [campanhaId: number] }>();
const t = useMensagens();
const ti = t.ideias;

const titulo = ref('');
const descricaoHtml = ref('');
const inicioEm = ref<string | null>(new Date().toISOString());
const terminoEm = ref<string | null>(new Date(Date.now() + 30 * 86_400_000).toISOString());
const responsavel = ref<PessoaEncontrada | null>(null);
const aceitaAnonimo = ref(true);
const premiacao = ref('');
const criterios = ref<{ nome: string; peso: number }[]>([{ nome: 'Impacto', peso: 2 }, { nome: 'Viabilidade', peso: 1 }]);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvando = ref(false);
const erro = ref<string | null>(null);

watch(
  () => props.aberto,
  (aberto) => {
    if (aberto) {
      titulo.value = '';
      descricaoHtml.value = '';
      inicioEm.value = new Date().toISOString();
      terminoEm.value = new Date(Date.now() + 30 * 86_400_000).toISOString();
      responsavel.value = null;
      aceitaAnonimo.value = true;
      premiacao.value = '';
      criterios.value = [{ nome: 'Impacto', peso: 2 }, { nome: 'Viabilidade', peso: 1 }];
      regra.value = { visibilidade: Visibilidade.PUBLICO, criterios: [] };
      erro.value = null;
    }
  },
);

async function buscarPessoas(termo: string): Promise<PessoaEncontrada[]> {
  const r = await listarColaboradores({ pagina: 1, escopo: 'TODOS', nome: termo });
  return r.itens.map((p) => ({ id: p.id, nome: p.nome, detalhe: p.cargo?.nome ?? null }));
}

function adicionarCriterio(): void {
  criterios.value = [...criterios.value, { nome: '', peso: 1 }];
}

function removerCriterio(idx: number): void {
  criterios.value = criterios.value.filter((_, i) => i !== idx);
}

async function enviar(): Promise<void> {
  erro.value = null;
  if (!inicioEm.value || !terminoEm.value || new Date(terminoEm.value).getTime() <= new Date(inicioEm.value).getTime()) {
    erro.value = t.eventos.erros.terminoMenor;
    return;
  }
  const validos = criterios.value.filter((c) => c.nome.trim().length >= 2);
  if (validos.length === 0) {
    erro.value = t.validacao.obrigatorio;
    return;
  }
  salvando.value = true;
  try {
    const salva = await salvarCampanha(null, {
      titulo: titulo.value.trim(),
      descricao_html: descricaoHtml.value.trim() || null,
      responsavel_id: responsavel.value?.id,
      inicio_em: inicioEm.value,
      termino_em: terminoEm.value,
      aceita_anonimo: aceitaAnonimo.value,
      premiacao: premiacao.value.trim() || null,
      criterios: validos.map((c) => ({ nome: c.nome.trim(), peso: c.peso })),
      regra: regra.value,
    });
    emit('salvo', salva.id);
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="ti.novaCampanha" largura="lg" @fechar="emit('fechar')">
    <form id="form-campanha-ideia" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="ti.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoData v-model="inicioEm" :rotulo="ti.campos.inicio" com-hora obrigatorio />
        <CampoData v-model="terminoEm" :rotulo="ti.campos.termino" com-hora obrigatorio />
      </div>
      <BuscaPessoa v-model="responsavel" :rotulo="ti.campos.responsavel" :buscar="buscarPessoas" />
      <CaixaSelecao v-model="aceitaAnonimo" :rotulo="ti.aceitaAnonimo" />
      <CampoAreaTexto v-model="premiacao" :rotulo="ti.campos.premiacao" :linhas="2" />

      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="rotulo-campo">{{ ti.campos.criterios }}</span>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarCriterio">{{ ti.campos.adicionarCriterio }}</BotaoBase>
        </div>
        <div v-for="(c, idx) in criterios" :key="idx" class="flex items-end gap-2">
          <div class="flex-1"><CampoTexto v-model="c.nome" :rotulo="ti.campos.criterioNome" obrigatorio /></div>
          <div class="w-24"><CampoNumero v-model="c.peso" :rotulo="ti.campos.criterioPeso" :minimo="1" :maximo="100" obrigatorio /></div>
          <button
            v-if="criterios.length > 1"
            type="button"
            class="mb-1 flex h-10 w-10 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-perigo"
            :aria-label="t.comum.excluir"
            @click="removerCriterio(idx)"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <EditorRico v-model="descricaoHtml" :rotulo="ti.campos.descricao" />
      <SeletorVisibilidade v-model="regra" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-campanha-ideia" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
