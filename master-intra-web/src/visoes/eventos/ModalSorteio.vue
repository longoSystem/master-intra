<script setup lang="ts">
import { ref } from 'vue';
import { Plus, Trash2 } from 'lucide-vue-next';
import { Visibilidade, type RegraVisibilidade } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import { useMensagens } from '@/composables/useMensagens';
import { salvarSorteio } from '@/servicos/eventos';
import { extrairErro } from '@/servicos/erros';

defineProps<{ aberto: boolean }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const te = t.eventos;

const titulo = ref('');
const descricaoHtml = ref('');
const inscricoesAte = ref<string | null>(new Date(Date.now() + 86_400_000).toISOString());
const sorteioEm = ref<string | null>(new Date(Date.now() + 172_800_000).toISOString());
const premios = ref<{ nome: string; quantidade: number }[]>([{ nome: '', quantidade: 1 }]);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PUBLICO, criterios: [] });
const salvando = ref(false);
const erro = ref<string | null>(null);

function adicionarPremio(): void {
  premios.value = [...premios.value, { nome: '', quantidade: 1 }];
}

function removerPremio(idx: number): void {
  premios.value = premios.value.filter((_, i) => i !== idx);
}

async function enviar(): Promise<void> {
  erro.value = null;
  if (!inscricoesAte.value || !sorteioEm.value || new Date(sorteioEm.value).getTime() <= new Date(inscricoesAte.value).getTime()) {
    erro.value = te.erros.sorteioAntesInscricao;
    return;
  }
  const validos = premios.value.filter((p) => p.nome.trim().length >= 2);
  if (validos.length === 0) {
    erro.value = te.erros.semPremios;
    return;
  }
  salvando.value = true;
  try {
    await salvarSorteio(null, {
      titulo: titulo.value.trim(),
      descricao_html: descricaoHtml.value.trim() || null,
      inscricoes_ate: inscricoesAte.value,
      sorteio_em: sorteioEm.value,
      premios: validos.map((p) => ({ nome: p.nome.trim(), quantidade: p.quantidade })),
      regra: regra.value,
    });
    emit('salvo');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="te.adicionarSorteio" largura="lg" @fechar="emit('fechar')">
    <form id="form-sorteio" class="space-y-4" @submit.prevent="enviar">
      <CampoTexto v-model="titulo" :rotulo="te.campos.titulo" obrigatorio />
      <div class="grid gap-4 sm:grid-cols-2">
        <CampoData v-model="inscricoesAte" :rotulo="te.campos.inscricoesAte" com-hora obrigatorio />
        <CampoData v-model="sorteioEm" :rotulo="te.campos.sorteioEm" com-hora obrigatorio />
      </div>
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="rotulo-campo">{{ te.campos.premios }}</span>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarPremio">{{ te.campos.adicionarPremio }}</BotaoBase>
        </div>
        <div v-for="(p, idx) in premios" :key="idx" class="flex items-end gap-2">
          <div class="flex-1"><CampoTexto v-model="p.nome" :rotulo="te.campos.premioNome" obrigatorio /></div>
          <div class="w-28"><CampoNumero v-model="p.quantidade" :rotulo="te.campos.premioQuantidade" :minimo="1" obrigatorio /></div>
          <button
            v-if="premios.length > 1"
            type="button"
            class="mb-1 flex h-10 w-10 items-center justify-center rounded-lg text-texto-apagado hover:bg-canvas hover:text-perigo"
            :aria-label="t.comum.excluir"
            @click="removerPremio(idx)"
          >
            <Trash2 class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <EditorRico v-model="descricaoHtml" :rotulo="te.campos.descricao" />
      <SeletorVisibilidade v-model="regra" />
      <p v-if="erro" class="text-sm text-perigo" role="alert">{{ erro }}</p>
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase tipo="submit" form="form-sorteio" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
