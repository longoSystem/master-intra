<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  FormatoCurso,
  LocalCurso,
  Visibilidade,
  VisibilidadeCurso,
  type AnexoDto,
  type AreaConhecimentoDto,
  type RegraVisibilidade,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import ModalBase from '@/componentes/base/ModalBase.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import BuscaPessoa, { type PessoaEncontrada } from '@/componentes/BuscaPessoa.vue';
import { hmsParaSegundos, validarCursoRapido } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import { criarCurso } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { listarUsuarios } from '@/servicos/usuarios';
import { useToastStore } from '@/stores/toast';

const props = defineProps<{
  aberto: boolean;
  areas: readonly AreaConhecimentoDto[];
}>();

const emit = defineEmits<{ fechar: []; criado: [id: number] }>();

const t = useMensagens();
const toast = useToastStore();

const nome = ref('');
const areaId = ref<number | null>(null);
const inicioEm = ref<string | null>(null);
const horas = ref<number | null>(1);
const minutos = ref<number | null>(0);
const segundos = ref<number | null>(0);
const local = ref<LocalCurso>(LocalCurso.ONLINE);
const endereco = ref('');
const link = ref('');
const descricaoHtml = ref('');
const capa = ref<AnexoDto[]>([]);
const visibilidade = ref<VisibilidadeCurso>(VisibilidadeCurso.PUBLICA);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PRIVADO, criterios: [] });
const convidadoSelecionado = ref<PessoaEncontrada | null>(null);
const convidados = ref<PessoaEncontrada[]>([]);
const certificadoHabilitado = ref(true);
const segundaPagina = ref(false);
const descricaoCertificado = ref('');

const salvando = ref(false);
const erro = ref<string | null>(null);

const opcoesLocal = [
  { valor: LocalCurso.ONLINE, rotulo: t.capacitacao.local.ONLINE },
  { valor: LocalCurso.PRESENCIAL, rotulo: t.capacitacao.local.PRESENCIAL },
] as const;

const opcoesVisibilidade = [
  { valor: VisibilidadeCurso.PUBLICA, rotulo: t.capacitacao.visibilidade.PUBLICA },
  { valor: VisibilidadeCurso.PRIVADA, rotulo: t.capacitacao.visibilidade.PRIVADA },
  { valor: VisibilidadeCurso.CONVIDADOS, rotulo: t.capacitacao.visibilidade.CONVIDADOS },
] as const;

const cargaHorariaSegundos = computed(() =>
  hmsParaSegundos({ horas: horas.value ?? 0, minutos: minutos.value ?? 0, segundos: segundos.value ?? 0 }),
);

watch(
  () => props.aberto,
  (valor) => {
    if (!valor) return;
    nome.value = '';
    areaId.value = null;
    inicioEm.value = null;
    horas.value = 1;
    minutos.value = 0;
    segundos.value = 0;
    local.value = LocalCurso.ONLINE;
    endereco.value = '';
    link.value = '';
    descricaoHtml.value = '';
    capa.value = [];
    visibilidade.value = VisibilidadeCurso.PUBLICA;
    regra.value = { visibilidade: Visibilidade.PRIVADO, criterios: [] };
    convidados.value = [];
    convidadoSelecionado.value = null;
    certificadoHabilitado.value = true;
    segundaPagina.value = false;
    descricaoCertificado.value = '';
    erro.value = null;
  },
);

watch(convidadoSelecionado, (pessoa) => {
  if (!pessoa) return;
  if (!convidados.value.some((c) => c.id === pessoa.id)) {
    convidados.value = [...convidados.value, pessoa];
  }
  convidadoSelecionado.value = null;
});

async function buscarPessoas(termo: string): Promise<readonly PessoaEncontrada[]> {
  const res = await listarUsuarios({ busca: termo, pagina: 1, por_pagina: 10 });
  return res.itens.map((u) => ({ id: u.id, nome: u.nome, detalhe: u.email }));
}

function removerConvidado(id: number): void {
  convidados.value = convidados.value.filter((c) => c.id !== id);
}

async function salvar(): Promise<void> {
  erro.value = validarCursoRapido({
    nome: nome.value,
    areaId: areaId.value,
    inicioEm: inicioEm.value,
    cargaHorariaSegundos: cargaHorariaSegundos.value,
    local: local.value,
    link: link.value,
    visibilidade: visibilidade.value,
    regra: regra.value,
    convidadosIds: convidados.value.map((c) => c.id),
    certificadoHabilitado: certificadoHabilitado.value,
    certificadoSegundaPagina: segundaPagina.value,
    certificadoDescricao: descricaoCertificado.value,
  });
  if (erro.value || !areaId.value || !inicioEm.value) return;

  salvando.value = true;
  try {
    const criado = await criarCurso({
      nome: nome.value.trim(),
      formato: FormatoCurso.RAPIDO,
      area_id: areaId.value,
      inicio_em: inicioEm.value,
      carga_horaria_segundos: cargaHorariaSegundos.value,
      local: local.value,
      endereco: local.value === LocalCurso.PRESENCIAL ? endereco.value.trim() || null : null,
      link: local.value === LocalCurso.ONLINE ? link.value.trim() : null,
      descricao_html: descricaoHtml.value.trim() || null,
      capa_anexo_id: capa.value[0]?.id ?? null,
      visibilidade: visibilidade.value,
      regra: visibilidade.value === VisibilidadeCurso.PRIVADA ? regra.value : undefined,
      convidados_ids: visibilidade.value === VisibilidadeCurso.CONVIDADOS ? convidados.value.map((c) => c.id) : [],
      certificado_habilitado: certificadoHabilitado.value,
      certificado_segunda_pagina: segundaPagina.value,
      certificado_descricao: segundaPagina.value ? descricaoCertificado.value.trim() : null,
    });
    toast.sucesso('Curso rápido criado.');
    emit('criado', criado.id);
    emit('fechar');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :titulo="t.capacitacao.novoRapido" largura="lg" @fechar="emit('fechar')">
    <form class="space-y-4" @submit.prevent="salvar">
      <div v-if="erro" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erro }}
      </div>

      <CampoTexto v-model="nome" :rotulo="t.capacitacao.campos.nome" obrigatorio :maxlength="200" />

      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          v-model="areaId"
          :rotulo="t.capacitacao.campos.area"
          :opcoes="areas.map((a) => ({ valor: a.id, rotulo: a.nome }))"
          obrigatorio
        />
        <CampoData v-model="inicioEm" :rotulo="t.capacitacao.campos.inicio" com-hora obrigatorio />
      </div>

      <div>
        <p class="rotulo-campo">{{ t.capacitacao.campos.cargaHoraria }}</p>
        <div class="grid grid-cols-3 gap-3">
          <CampoNumero v-model="horas" :rotulo="t.capacitacao.campos.horas" :minimo="0" :maximo="999" />
          <CampoNumero v-model="minutos" :rotulo="t.capacitacao.campos.minutos" :minimo="0" :maximo="59" />
          <CampoNumero v-model="segundos" :rotulo="t.capacitacao.campos.segundos" :minimo="0" :maximo="59" />
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <CampoSelecao v-model="local" :rotulo="t.capacitacao.campos.local" :opcoes="opcoesLocal" obrigatorio />
        <CampoTexto
          v-if="local === LocalCurso.ONLINE"
          v-model="link"
          :rotulo="t.capacitacao.campos.link"
          tipo="url"
          obrigatorio
          placeholder="https://..."
        />
        <CampoTexto v-else v-model="endereco" :rotulo="t.capacitacao.campos.endereco" :maxlength="300" />
      </div>

      <EditorRico v-model="descricaoHtml" :rotulo="t.capacitacao.campos.descricao" />

      <div class="space-y-2 rounded-xl border border-borda bg-canvas p-4">
        <CaixaSelecao v-model="certificadoHabilitado" :rotulo="t.capacitacao.campos.certificadoHabilitado" />
        <CaixaSelecao v-if="certificadoHabilitado" v-model="segundaPagina" :rotulo="t.capacitacao.campos.segundaPagina" />
        <CampoTexto
          v-if="certificadoHabilitado && segundaPagina"
          v-model="descricaoCertificado"
          :rotulo="t.capacitacao.campos.descricaoCertificado"
          obrigatorio
          :maxlength="4000"
        />
      </div>

      <UploadAnexos v-model="capa" :maximo="1" aceitar="image/jpeg,image/png,image/webp" :rotulo="t.capacitacao.campos.capa" />

      <CampoSelecao v-model="visibilidade" :rotulo="t.capacitacao.campos.visibilidade" :opcoes="opcoesVisibilidade" obrigatorio />
      <SeletorVisibilidade v-if="visibilidade === VisibilidadeCurso.PRIVADA" v-model="regra" />

      <div v-if="visibilidade === VisibilidadeCurso.CONVIDADOS" class="space-y-2">
        <BuscaPessoa v-model="convidadoSelecionado" :rotulo="t.capacitacao.campos.convidados" :buscar="buscarPessoas" />
        <ul v-if="convidados.length > 0" class="flex flex-wrap gap-2">
          <li
            v-for="c in convidados"
            :key="c.id"
            class="inline-flex items-center gap-2 rounded-lg border border-borda bg-canvas px-3 py-1 text-xs font-medium"
          >
            <span>{{ c.nome }}</span>
            <button type="button" class="text-texto-secundario hover:text-perigo" @click="removerConvidado(c.id)">×</button>
          </li>
        </ul>
      </div>
    </form>

    <template #rodape>
      <BotaoBase variante="fantasma" @click="emit('fechar')">{{ t.comum.cancelar }}</BotaoBase>
      <BotaoBase :carregando="salvando" @click="salvar">{{ t.comum.salvar }}</BotaoBase>
    </template>
  </ModalBase>
</template>
