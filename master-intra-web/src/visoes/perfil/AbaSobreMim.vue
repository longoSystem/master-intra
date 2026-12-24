<script setup lang="ts">
import { computed, ref } from 'vue';
import { Lock, Pencil, Plus } from 'lucide-vue-next';
import type { PerfilColaboradorDto, PerfilProprioDto, TipoEtiqueta } from '@master-intra/contratos';
import MenuAcoes, { type AcaoMenu } from '@/componentes/MenuAcoes.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import ModalEditarSobre, { type ModoEdicaoSobre } from '@/visoes/perfil/ModalEditarSobre.vue';
import ModalEtiquetas from '@/visoes/perfil/ModalEtiquetas.vue';
import { useMensagens } from '@/composables/useMensagens';
import { mascarar } from '@/utils/formatacao';

interface LinhaDado {
  readonly rotulo: string;
  readonly valor: string | null;
  readonly link?: string | null;
}

/** RF-PER-01..05: dados da empresa (somente leitura, RN-PER-01), pessoais, contato e etiquetas. */
const props = withDefaults(defineProps<{ perfil: PerfilColaboradorDto; proprio?: PerfilProprioDto | null }>(), { proprio: null });
const emit = defineEmits<{ recarregar: [] }>();
const t = useMensagens();

const modoEdicao = ref<ModoEdicaoSobre | null>(null);
const etiquetaAberta = ref<TipoEtiqueta | null>(null);

const aniversario = computed(() => {
  const a = props.perfil.aniversario;
  return a ? `${String(a.dia).padStart(2, '0')}/${String(a.mes).padStart(2, '0')}` : null;
});

const empresa = computed<LinhaDado[]>(() => [
  { rotulo: t.perfil.campos.cargo, valor: props.perfil.cargo?.nome ?? null },
  { rotulo: t.perfil.campos.departamento, valor: props.perfil.departamento?.nome ?? null },
  { rotulo: t.perfil.campos.unidade, valor: props.perfil.unidade?.nome ?? null },
  { rotulo: t.perfil.campos.superior, valor: props.perfil.superior?.nome ?? null, link: props.perfil.superior ? `/perfil/${props.perfil.superior.id}` : null },
  { rotulo: t.perfil.campos.email, valor: props.perfil.email },
  { rotulo: t.perfil.campos.ramal, valor: props.perfil.ramal },
]);

const pessoais = computed<LinhaDado[]>(() => {
  const d = props.proprio?.dados_pessoais;
  const cidade = [props.perfil.cidade, props.perfil.uf].filter(Boolean).join(' / ') || null;
  const base: LinhaDado[] = [
    { rotulo: t.perfil.campos.cidade, valor: cidade },
    { rotulo: t.perfil.campos.aniversario, valor: aniversario.value },
    { rotulo: t.perfil.campos.linkedin_url, valor: props.perfil.linkedin_url, link: props.perfil.linkedin_url },
  ];
  if (!d) return base;
  return [
    ...base,
    { rotulo: t.perfil.campos.naturalidade, valor: d.naturalidade ?? null },
    { rotulo: t.perfil.campos.genero, valor: d.genero ?? null },
    { rotulo: t.perfil.campos.etnia, valor: d.etnia ?? null },
    { rotulo: t.perfil.campos.estado_civil, valor: d.estado_civil ?? null },
    { rotulo: t.perfil.campos.filhos, valor: d.filhos === null || d.filhos === undefined ? null : String(d.filhos) },
    { rotulo: t.perfil.campos.tamanho_camiseta, valor: d.tamanho_camiseta ?? null },
  ];
});

const contato = computed<LinhaDado[]>(() => {
  const c = props.proprio?.contato;
  if (!c) return [{ rotulo: t.perfil.campos.telefone, valor: props.perfil.telefone ? mascarar(props.perfil.telefone, 'TELEFONE') : null }];
  return [
    { rotulo: t.perfil.campos.telefone_pessoal, valor: c.telefone_pessoal ? mascarar(c.telefone_pessoal, 'TELEFONE') : null },
    { rotulo: t.perfil.campos.celular_corporativo, valor: c.celular_corporativo ? mascarar(c.celular_corporativo, 'TELEFONE') : null },
    { rotulo: t.perfil.campos.email_pessoal, valor: c.email_pessoal ?? null },
  ];
});

const etiquetas = computed(() => [
  { tipo: 'HABILIDADE' as const, titulo: t.perfil.habilidades, itens: props.perfil.habilidades },
  { tipo: 'INTERESSE' as const, titulo: t.perfil.interesses, itens: props.perfil.interesses },
]);
const etiquetaAtual = computed(() => etiquetas.value.find((e) => e.tipo === etiquetaAberta.value) ?? null);

const acoesEditar = computed<AcaoMenu[]>(() => [
  { rotulo: t.perfil.editarDados, executar: () => (modoEdicao.value = 'pessoal') },
  { rotulo: t.perfil.editarContato, executar: () => (modoEdicao.value = 'contato') },
]);

function aoSalvar(): void {
  modoEdicao.value = null;
  etiquetaAberta.value = null;
  emit('recarregar');
}
</script>

<template>
  <div class="grid gap-5 lg:grid-cols-2">
    <section class="superficie p-4 sm:p-5" aria-labelledby="titulo-pessoais">
      <header class="mb-3 flex items-center justify-between gap-3">
        <h2 id="titulo-pessoais" class="text-base font-semibold text-texto">{{ t.perfil.informacoesPessoais }}</h2>
        <MenuAcoes v-if="proprio" :rotulo="t.perfil.editar" texto-visivel :icone="Pencil" :acoes="acoesEditar" />
      </header>
      <p v-if="perfil.sobre" class="mb-4 whitespace-pre-line text-sm text-texto-secundario">{{ perfil.sobre }}</p>
      <dl class="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <div v-for="linha in pessoais" :key="linha.rotulo">
          <dt class="text-xs text-texto-apagado">{{ linha.rotulo }}</dt>
          <dd class="break-words text-sm text-texto">
            <a v-if="linha.link && linha.valor" :href="linha.link" target="_blank" rel="noopener noreferrer" class="text-primaria underline-offset-2 hover:underline">{{ linha.valor }}</a>
            <template v-else>{{ linha.valor ?? t.perfil.naoInformado }}</template>
          </dd>
        </div>
      </dl>
      <h3 class="mb-3 mt-5 text-sm font-semibold text-texto">{{ t.perfil.contato }}</h3>
      <dl class="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        <div v-for="linha in contato" :key="linha.rotulo">
          <dt class="text-xs text-texto-apagado">{{ linha.rotulo }}</dt>
          <dd class="numeros break-words text-sm text-texto">{{ linha.valor ?? t.perfil.naoInformado }}</dd>
        </div>
      </dl>
    </section>

    <div class="flex flex-col gap-5">
      <section class="superficie p-4 sm:p-5" aria-labelledby="titulo-empresa">
        <header class="mb-3 flex items-center justify-between gap-3">
          <h2 id="titulo-empresa" class="text-base font-semibold text-texto">{{ t.perfil.dadosEmpresa }}</h2>
          <span class="flex items-center gap-1 text-xs text-texto-apagado" :title="t.perfil.rhAjuda"><Lock class="h-3.5 w-3.5" aria-hidden="true" />{{ t.perfil.gerenciadoRh }}</span>
        </header>
        <dl class="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <div v-for="linha in empresa" :key="linha.rotulo">
            <dt class="text-xs text-texto-apagado">{{ linha.rotulo }}</dt>
            <dd class="break-words text-sm text-texto">
              <RouterLink v-if="linha.link && linha.valor" :to="linha.link" class="text-primaria underline-offset-2 hover:underline">{{ linha.valor }}</RouterLink>
              <template v-else>{{ linha.valor ?? t.perfil.naoInformado }}</template>
            </dd>
          </div>
        </dl>
        <p v-if="proprio" class="mt-3 text-xs text-texto-apagado">{{ t.perfil.rhAjuda }}</p>
      </section>

      <section class="superficie p-4 sm:p-5" aria-labelledby="titulo-etiquetas">
        <h2 id="titulo-etiquetas" class="mb-3 text-base font-semibold text-texto">{{ t.perfil.habilidadesInteresses }}</h2>
        <div v-for="grupo in etiquetas" :key="grupo.tipo" class="mt-3 first-of-type:mt-0">
          <div class="flex items-center justify-between gap-3">
            <h3 class="text-sm font-medium text-texto-secundario">{{ grupo.titulo }}</h3>
            <BotaoBase v-if="proprio" variante="fantasma" tamanho="sm" :icone="grupo.itens.length ? Pencil : Plus" @click="etiquetaAberta = grupo.tipo">
              {{ grupo.itens.length ? t.perfil.editar : t.perfil.inserir }}
            </BotaoBase>
          </div>
          <ul v-if="grupo.itens.length" class="mt-2 flex flex-wrap gap-2">
            <li v-for="item in grupo.itens" :key="item" class="rounded-full bg-canvas px-3 py-1 text-sm text-texto-secundario">{{ item }}</li>
          </ul>
          <p v-else class="mt-1 text-sm text-texto-apagado">{{ t.perfil.semEtiquetas }}</p>
        </div>
      </section>
    </div>

    <ModalEditarSobre v-if="proprio" :aberto="modoEdicao !== null" :modo="modoEdicao ?? 'pessoal'" :perfil="proprio" @fechar="modoEdicao = null" @salvo="aoSalvar" />
    <ModalEtiquetas
      v-if="proprio && etiquetaAtual"
      :aberto="etiquetaAberta !== null"
      :tipo="etiquetaAtual.tipo"
      :titulo="etiquetaAtual.titulo"
      :iniciais="etiquetaAtual.itens"
      @fechar="etiquetaAberta = null"
      @salvo="aoSalvar"
    />
  </div>
</template>
