<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Paperclip, X } from 'lucide-vue-next';
import { Escolaridade, type AnexoDto, type ItemCurriculoDto, type TipoItemCurriculo } from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoAreaTexto from '@/componentes/base/CampoAreaTexto.vue';
import CampoDataCivil from '@/componentes/base/CampoDataCivil.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import { rascunhoDeItem, rascunhoVazio, useFormularioCurriculo } from '@/composables/useFormularioCurriculo';
import { useMensagens } from '@/composables/useMensagens';
import { extrairErro } from '@/servicos/erros';
import { atualizarItemCurriculo, criarItemCurriculo } from '@/servicos/perfil';
import { useToastStore } from '@/stores/toast';

/** RF-PER-10/11: inclusão/edição de item do currículo; cursos aceitam certificado. */
const props = withDefaults(defineProps<{ aberto: boolean; tipo: TipoItemCurriculo; item?: ItemCurriculoDto | null; proximaOrdem?: number }>(), {
  item: null,
  proximaOrdem: 0,
});
const emit = defineEmits<{ fechar: []; salvo: [] }>();
const t = useMensagens();
const toast = useToastStore();
const { rascunho: r, erros, iniciar, validar } = useFormularioCurriculo(t.comum.campoObrigatorio);

const anexos = ref<AnexoDto[]>([]);
const salvando = ref(false);
const c = t.perfil.curriculo.campos;
const opcoesEscolaridade = Object.values(Escolaridade).map((v) => ({ valor: v, rotulo: t.perfil.curriculo.escolaridades[v] }));
const titulo = computed(() => (props.item ? t.perfil.curriculo.editar : t.perfil.curriculo.novo)(t.perfil.curriculo.tipos[props.tipo]));
const certificadoExistente = computed(() => r.value.certificado_anexo_id !== null && anexos.value.length === 0);

watch(
  () => props.aberto,
  (aberto) => {
    if (!aberto) return;
    anexos.value = [];
    iniciar(props.item ? rascunhoDeItem(props.item.dados, props.item.ordem) : rascunhoVazio(props.tipo, props.proximaOrdem));
  },
  { immediate: true },
);

watch(anexos, (lista) => {
  if (lista[0]) r.value.certificado_anexo_id = lista[0].id;
});

function removerCertificado(): void {
  r.value.certificado_anexo_id = null;
  anexos.value = [];
}

async function salvar(): Promise<void> {
  const dados = validar();
  if (!dados) return;
  salvando.value = true;
  try {
    const entrada = { ordem: r.value.ordem ?? 0, dados };
    if (props.item) await atualizarItemCurriculo(props.item.id, entrada);
    else await criarItemCurriculo(entrada);
    toast.sucesso(t.perfil.curriculo.salvo);
    emit('salvo');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="titulo" largura="lg" :fechar-ao-clicar-fora="false" @fechar="emit('fechar')">
    <form class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="salvar">
      <template v-if="r.tipo === 'FORMACAO'">
        <CampoSelecao v-model="r.escolaridade" :opcoes="opcoesEscolaridade" :rotulo="c['escolaridade'] ?? ''" obrigatorio :erro="erros['escolaridade']" :placeholder="t.comum.selecione" />
        <CampoTexto v-model="r.curso" :rotulo="c['curso'] ?? ''" obrigatorio :maxlength="150" :erro="erros['curso']" />
        <CampoTexto v-model="r.instituicao" :rotulo="c['instituicao'] ?? ''" obrigatorio :maxlength="150" :erro="erros['instituicao']" />
        <CampoTexto v-model="r.localidade" :rotulo="c['localidade'] ?? ''" :maxlength="100" :erro="erros['localidade']" />
        <CampoNumero v-model="r.ano_conclusao" :rotulo="c['ano_conclusao'] ?? ''" :obrigatorio="!r.em_andamento" :minimo="1950" :maximo="2100" :desabilitado="r.em_andamento" :erro="erros['ano_conclusao']" />
        <div class="flex items-end pb-2">
          <CaixaSelecao v-model="r.em_andamento" :rotulo="c['em_andamento'] ?? ''" />
        </div>
      </template>

      <template v-else-if="r.tipo === 'EXPERIENCIA'">
        <CampoTexto v-model="r.empresa" :rotulo="c['empresa'] ?? ''" obrigatorio :maxlength="150" :erro="erros['empresa']" />
        <CampoTexto v-model="r.cargo" :rotulo="c['cargo'] ?? ''" obrigatorio :maxlength="150" :erro="erros['cargo']" />
        <CampoDataCivil v-model="r.admissao" :rotulo="c['admissao'] ?? ''" obrigatorio :erro="erros['admissao']" />
        <CampoDataCivil v-model="r.saida" :rotulo="c['saida'] ?? ''" :ajuda="t.perfil.curriculo.saidaAjuda" :erro="erros['saida']" />
        <div class="sm:col-span-2">
          <CampoAreaTexto v-model="r.descricao" :rotulo="c['descricao'] ?? ''" :maxlength="2000" :erro="erros['descricao']" />
        </div>
      </template>

      <template v-else-if="r.tipo === 'CURSO_PALESTRA'">
        <CampoTexto v-model="r.nome" :rotulo="c['nome'] ?? ''" obrigatorio :maxlength="150" :erro="erros['nome']" />
        <CampoDataCivil v-model="r.data" :rotulo="c['data'] ?? ''" obrigatorio :erro="erros['data']" />
        <CampoTexto v-model="r.instituicao" :rotulo="c['instituicao'] ?? ''" :maxlength="150" :erro="erros['instituicao']" />
        <CampoNumero v-model="r.carga_horaria" :rotulo="c['carga_horaria'] ?? ''" :minimo="1" :maximo="10000" :erro="erros['carga_horaria']" />
        <div class="sm:col-span-2">
          <p class="rotulo-campo">{{ t.perfil.curriculo.certificado }}</p>
          <div v-if="certificadoExistente" class="mt-1 flex items-center gap-2 rounded-lg border border-borda px-3 py-2 text-sm text-texto">
            <Paperclip class="h-4 w-4 text-texto-apagado" aria-hidden="true" />
            <span class="flex-1">{{ t.perfil.curriculo.comCertificado }}</span>
            <button type="button" class="rounded p-1 text-texto-apagado hover:text-perigo" :aria-label="t.comum.excluir" @click="removerCertificado">
              <X class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <UploadAnexos v-else v-model="anexos" :maximo="1" aceitar="application/pdf,image/png,image/jpeg" :rotulo="t.perfil.curriculo.certificadoAjuda" />
        </div>
      </template>

      <template v-else-if="r.tipo === 'PROJETO'">
        <div class="sm:col-span-2">
          <CampoTexto v-model="r.nome" :rotulo="c['nome'] ?? ''" obrigatorio :maxlength="150" :erro="erros['nome']" />
        </div>
        <CampoDataCivil v-model="r.inicio" :rotulo="c['inicio'] ?? ''" :erro="erros['inicio']" />
        <CampoDataCivil v-model="r.fim" :rotulo="c['fim'] ?? ''" :erro="erros['fim']" />
        <div class="sm:col-span-2">
          <CampoAreaTexto v-model="r.descricao" :rotulo="c['descricao'] ?? ''" :maxlength="2000" :erro="erros['descricao']" />
        </div>
      </template>

      <div v-else class="sm:col-span-2">
        <CampoAreaTexto v-model="r.texto" :rotulo="c['texto'] ?? ''" obrigatorio :maxlength="2000" :linhas="5" :erro="erros['texto']" />
      </div>

      <CampoNumero v-model="r.ordem" :rotulo="c['ordem'] ?? ''" :minimo="0" :maximo="999" />
    </form>
    <template #rodape>
      <BotaoBase variante="secundario" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
