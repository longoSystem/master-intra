<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Plus, Trash2 } from 'lucide-vue-next';
import {
  FormatoCurso,
  LocalCurso,
  TipoAulaCurso,
  TipoQuestao,
  Visibilidade,
  VisibilidadeCurso,
  type AnexoDto,
  type AreaConhecimentoDto,
  type RegraVisibilidade,
} from '@master-intra/contratos';
import AbasSublinhadas from '@/componentes/base/AbasSublinhadas.vue';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoData from '@/componentes/base/CampoData.vue';
import CampoNumero from '@/componentes/base/CampoNumero.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import CampoTexto from '@/componentes/base/CampoTexto.vue';
import EditorRico from '@/componentes/base/EditorRico.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import SeletorVisibilidade from '@/componentes/base/SeletorVisibilidade.vue';
import UploadAnexos from '@/componentes/base/UploadAnexos.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { hmsParaSegundos, segundosParaHms } from '@/composables/useCapacitacao';
import { useMensagens } from '@/composables/useMensagens';
import {
  criarCurso,
  detalharCurso,
  editarCurso,
  listarAreasCapacitacao,
  publicarCurso,
  salvarAvaliacaoCurso,
  salvarGradeCurso,
  salvarObrigatoriedadesCurso,
} from '@/servicos/capacitacao';
import { listarOpcoesCriterio, type OpcaoCriterio } from '@/servicos/comuns';
import { extrairErro } from '@/servicos/erros';
import { useToastStore } from '@/stores/toast';

type AbaCurso = 'gerais' | 'grade' | 'avaliacao' | 'obrigatoriedades';

interface AulaForm {
  id?: number;
  titulo: string;
  tipo: TipoAulaCurso;
  corpo_html: string;
  url: string;
  anexo: AnexoDto[];
  duracao_segundos: number | null;
  obrigatoria: boolean;
}

interface ModuloForm {
  id?: number;
  titulo: string;
  descricao: string;
  aulas: AulaForm[];
}

interface QuestaoForm {
  enunciado: string;
  tipo: TipoQuestao;
  peso: number | null;
  opcoes: { texto: string; correta: boolean }[];
}

interface ObrigatoriedadeForm {
  cargo_id: number | null;
  departamento_id: number | null;
  prazo_dias: number | null;
}

const t = useMensagens();
const route = useRoute();
const router = useRouter();
const toast = useToastStore();

const idEdicao = computed(() => (route.params['id'] ? Number(route.params['id']) : null));
const cursoId = ref<number | null>(idEdicao.value);
const aba = ref<AbaCurso>('gerais');
const carregando = ref(true);
const salvando = ref(false);
const erro = ref<string | null>(null);

const areas = ref<AreaConhecimentoDto[]>([]);
const cargos = ref<OpcaoCriterio[]>([]);
const departamentos = ref<OpcaoCriterio[]>([]);

const nome = ref('');
const areaId = ref<number | null>(null);
const inicioEm = ref<string | null>(null);
const horas = ref<number | null>(2);
const minutos = ref<number | null>(0);
const local = ref<LocalCurso>(LocalCurso.ONLINE);
const link = ref('');
const endereco = ref('');
const descricaoHtml = ref('');
const visibilidade = ref<VisibilidadeCurso>(VisibilidadeCurso.PUBLICA);
const regra = ref<RegraVisibilidade>({ visibilidade: Visibilidade.PRIVADO, criterios: [] });
const certificadoHabilitado = ref(true);
const segundaPagina = ref(false);
const descricaoCertificado = ref('');

const modulos = ref<ModuloForm[]>([]);
const tituloAvaliacao = ref('Avaliação final');
const notaMinima = ref<number | null>(70);
const maxTentativas = ref<number | null>(3);
const questoes = ref<QuestaoForm[]>([]);
const obrigatoriedades = ref<ObrigatoriedadeForm[]>([]);

onMounted(async () => {
  try {
    const [listaAreas, listaCargos, listaDeps] = await Promise.all([
      listarAreasCapacitacao(),
      listarOpcoesCriterio('CARGO'),
      listarOpcoesCriterio('DEPARTAMENTO'),
    ]);
    areas.value = listaAreas;
    cargos.value = listaCargos;
    departamentos.value = listaDeps;

    if (cursoId.value) {
      const c = await detalharCurso(cursoId.value);
      nome.value = c.nome;
      areaId.value = c.area.id;
      inicioEm.value = c.inicio_em;
      const hms = segundosParaHms(c.carga_horaria_segundos);
      horas.value = hms.horas;
      minutos.value = hms.minutos;
      local.value = c.local;
      link.value = c.link ?? '';
      endereco.value = c.endereco ?? '';
      descricaoHtml.value = c.descricao_html ?? '';
      visibilidade.value = c.visibilidade;
      certificadoHabilitado.value = c.certificado_habilitado;
      if (c.gestao) {
        regra.value = c.gestao.regra;
        segundaPagina.value = c.gestao.certificado_segunda_pagina;
        descricaoCertificado.value = c.gestao.certificado_descricao ?? '';
        obrigatoriedades.value = c.gestao.obrigatoriedades.map((o) => ({
          cargo_id: o.cargo?.id ?? null,
          departamento_id: o.departamento?.id ?? null,
          prazo_dias: o.prazo_dias,
        }));
      }
      modulos.value = c.modulos.map((m) => ({
        id: m.id,
        titulo: m.titulo,
        descricao: m.descricao ?? '',
        aulas: m.aulas.map((a) => ({
          id: a.id,
          titulo: a.titulo,
          tipo: a.tipo,
          corpo_html: '',
          url: '',
          anexo: [],
          duracao_segundos: a.duracao_segundos,
          obrigatoria: a.obrigatoria,
        })),
      }));
    }
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
});

async function salvarGerais(): Promise<void> {
  erro.value = null;
  if (!nome.value.trim() || !areaId.value || !inicioEm.value) {
    erro.value = 'Preencha nome, área e data de início.';
    return;
  }
  salvando.value = true;
  try {
    const entrada = {
      nome: nome.value.trim(),
      formato: FormatoCurso.COMPLETO,
      area_id: areaId.value,
      inicio_em: inicioEm.value,
      carga_horaria_segundos: hmsParaSegundos({ horas: horas.value ?? 0, minutos: minutos.value ?? 0, segundos: 0 }),
      local: local.value,
      endereco: local.value === LocalCurso.PRESENCIAL ? endereco.value.trim() || null : null,
      link: local.value === LocalCurso.ONLINE ? link.value.trim() : null,
      descricao_html: descricaoHtml.value.trim() || null,
      visibilidade: visibilidade.value,
      regra: visibilidade.value === VisibilidadeCurso.PRIVADA ? regra.value : undefined,
      convidados_ids: [],
      certificado_habilitado: certificadoHabilitado.value,
      certificado_segunda_pagina: segundaPagina.value,
      certificado_descricao: segundaPagina.value ? descricaoCertificado.value.trim() : null,
    };
    const salvo = cursoId.value ? await editarCurso(cursoId.value, entrada) : await criarCurso(entrada);
    cursoId.value = salvo.id;
    toast.sucesso('Dados gerais salvos.');
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    salvando.value = false;
  }
}

function adicionarModulo(): void {
  modulos.value = [...modulos.value, { titulo: '', descricao: '', aulas: [] }];
}

function adicionarAula(mIdx: number): void {
  const m = modulos.value[mIdx];
  if (!m) return;
  m.aulas.push({ titulo: '', tipo: TipoAulaCurso.TEXTO, corpo_html: '', url: '', anexo: [], duracao_segundos: 300, obrigatoria: true });
}

async function salvarGrade(): Promise<void> {
  if (!cursoId.value) return;
  salvando.value = true;
  try {
    await salvarGradeCurso(cursoId.value, {
      modulos: modulos.value.map((m) => ({
        id: m.id,
        titulo: m.titulo.trim(),
        descricao: m.descricao.trim() || null,
        aulas: m.aulas.map((a) => ({
          id: a.id,
          titulo: a.titulo.trim(),
          tipo: a.tipo,
          corpo_html: a.tipo === TipoAulaCurso.TEXTO ? a.corpo_html : null,
          url: a.tipo === TipoAulaCurso.VIDEO || a.tipo === TipoAulaCurso.LINK ? a.url.trim() || null : null,
          anexo_id: a.tipo === TipoAulaCurso.DOCUMENTO || a.tipo === TipoAulaCurso.VIDEO ? a.anexo[0]?.id ?? null : null,
          duracao_segundos: a.duracao_segundos,
          obrigatoria: a.obrigatoria,
        })),
      })),
    });
    toast.sucesso('Grade curricular salva.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

function adicionarQuestao(): void {
  questoes.value = [
    ...questoes.value,
    {
      enunciado: '',
      tipo: TipoQuestao.UNICA_ESCOLHA,
      peso: 1,
      opcoes: [
        { texto: '', correta: true },
        { texto: '', correta: false },
      ],
    },
  ];
}

async function salvarAvaliacao(): Promise<void> {
  if (!cursoId.value) return;
  salvando.value = true;
  try {
    await salvarAvaliacaoCurso(cursoId.value, {
      titulo: tituloAvaliacao.value.trim(),
      nota_minima: notaMinima.value ?? 70,
      max_tentativas: maxTentativas.value,
      questoes: questoes.value.map((q) => ({
        enunciado: q.enunciado.trim(),
        tipo: q.tipo,
        peso: q.peso ?? 1,
        opcoes: q.opcoes.map((o) => ({ texto: o.texto.trim(), correta: o.correta })),
      })),
    });
    toast.sucesso('Avaliação salva.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

function adicionarObrigatoriedade(): void {
  obrigatoriedades.value = [...obrigatoriedades.value, { cargo_id: null, departamento_id: null, prazo_dias: 30 }];
}

async function salvarObrigatoriedades(): Promise<void> {
  if (!cursoId.value) return;
  salvando.value = true;
  try {
    await salvarObrigatoriedadesCurso(cursoId.value, {
      regras: obrigatoriedades.value.map((o) => ({
        cargo_id: o.cargo_id,
        departamento_id: o.departamento_id,
        prazo_dias: o.prazo_dias ?? 30,
      })),
    });
    toast.sucesso('Obrigatoriedades salvas.');
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  } finally {
    salvando.value = false;
  }
}

async function publicar(): Promise<void> {
  if (!cursoId.value) return;
  try {
    await publicarCurso(cursoId.value);
    toast.sucesso('Curso publicado.');
    void router.push({ name: 'capacitacao-curso', params: { id: cursoId.value } });
  } catch (e) {
    toast.erro(extrairErro(e).mensagem);
  }
}
</script>

<template>
  <LayoutModulo
    :titulo="cursoId ? 'Configurar curso completo' : t.capacitacao.novoCompleto"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: t.capacitacao.novoCompleto },
    ]"
  >
    <template #acoes>
      <BotaoBase v-if="cursoId" @click="publicar">{{ t.capacitacao.acoes.publicar }}</BotaoBase>
    </template>

    <EstadoCarregando v-if="carregando" :linhas="6" />
    <div v-else class="space-y-5">
      <div v-if="erro" role="alert" class="rounded-lg border border-perigo/30 bg-perigo-suave px-3 py-2 text-sm text-perigo">
        {{ erro }}
      </div>

      <AbasSublinhadas
        v-model="aba"
        rotulo="Etapas do curso"
        :abas="[
          { valor: 'gerais', rotulo: 'Dados gerais' },
          { valor: 'grade', rotulo: 'Módulos e aulas' },
          { valor: 'avaliacao', rotulo: 'Avaliação' },
          { valor: 'obrigatoriedades', rotulo: 'Obrigatoriedades' },
        ]"
      />

      <form v-if="aba === 'gerais'" class="space-y-4 rounded-xl border border-borda bg-superficie p-6" @submit.prevent="salvarGerais">
        <CampoTexto v-model="nome" :rotulo="t.capacitacao.campos.nome" obrigatorio />
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoSelecao v-model="areaId" :rotulo="t.capacitacao.campos.area" :opcoes="areas.map((a) => ({ valor: a.id, rotulo: a.nome }))" obrigatorio />
          <CampoData v-model="inicioEm" :rotulo="t.capacitacao.campos.inicio" com-hora obrigatorio />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoNumero v-model="horas" :rotulo="t.capacitacao.campos.horas" :minimo="0" :maximo="999" />
          <CampoNumero v-model="minutos" :rotulo="t.capacitacao.campos.minutos" :minimo="0" :maximo="59" />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <CampoSelecao
            v-model="local"
            :rotulo="t.capacitacao.campos.local"
            :opcoes="[
              { valor: LocalCurso.ONLINE, rotulo: t.capacitacao.local.ONLINE },
              { valor: LocalCurso.PRESENCIAL, rotulo: t.capacitacao.local.PRESENCIAL },
            ]"
          />
          <CampoTexto v-if="local === LocalCurso.ONLINE" v-model="link" :rotulo="t.capacitacao.campos.link" tipo="url" obrigatorio />
          <CampoTexto v-else v-model="endereco" :rotulo="t.capacitacao.campos.endereco" />
        </div>
        <EditorRico v-model="descricaoHtml" :rotulo="t.capacitacao.campos.descricao" />
        <CaixaSelecao v-model="certificadoHabilitado" :rotulo="t.capacitacao.campos.certificadoHabilitado" />
        <SeletorVisibilidade v-if="visibilidade === VisibilidadeCurso.PRIVADA" v-model="regra" />
        <div class="flex justify-end">
          <BotaoBase type="submit" :carregando="salvando">{{ t.comum.salvar }}</BotaoBase>
        </div>
      </form>

      <section v-else-if="aba === 'grade'" class="space-y-4 rounded-xl border border-borda bg-superficie p-6">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-semibold text-texto">Módulos e aulas</h2>
          <BotaoBase variante="secundario" :icone="Plus" @click="adicionarModulo">Adicionar módulo</BotaoBase>
        </div>
        <div v-for="(mod, mIdx) in modulos" :key="mIdx" class="space-y-3 rounded-xl border border-borda bg-canvas p-4">
          <div class="flex items-end gap-2">
            <div class="flex-1"><CampoTexto v-model="mod.titulo" rotulo="Título do módulo" obrigatorio /></div>
            <BotaoBase variante="fantasma" :icone="Trash2" aria-label="Remover módulo" @click="modulos.splice(mIdx, 1)" />
          </div>
          <div v-for="(aula, aIdx) in mod.aulas" :key="aIdx" class="space-y-2 rounded-lg border border-borda bg-superficie p-3">
            <div class="grid gap-3 sm:grid-cols-2">
              <CampoTexto v-model="aula.titulo" rotulo="Título da aula" obrigatorio />
              <CampoSelecao
                v-model="aula.tipo"
                rotulo="Tipo"
                :opcoes="[
                  { valor: TipoAulaCurso.TEXTO, rotulo: 'Texto' },
                  { valor: TipoAulaCurso.VIDEO, rotulo: 'Vídeo' },
                  { valor: TipoAulaCurso.DOCUMENTO, rotulo: 'Documento' },
                  { valor: TipoAulaCurso.LINK, rotulo: 'Link externo' },
                ]"
              />
            </div>
            <EditorRico v-if="aula.tipo === TipoAulaCurso.TEXTO" v-model="aula.corpo_html" rotulo="Conteúdo da aula" />
            <CampoTexto v-else-if="aula.tipo === TipoAulaCurso.VIDEO || aula.tipo === TipoAulaCurso.LINK" v-model="aula.url" rotulo="URL (HTTPS)" tipo="url" />
            <UploadAnexos v-else v-model="aula.anexo" :maximo="1" rotulo="Documento da aula" />
          </div>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarAula(mIdx)">Adicionar aula</BotaoBase>
        </div>
        <div class="flex justify-end">
          <BotaoBase :carregando="salvando" :desabilitado="!cursoId" @click="salvarGrade">Salvar grade</BotaoBase>
        </div>
      </section>

      <section v-else-if="aba === 'avaliacao'" class="space-y-4 rounded-xl border border-borda bg-superficie p-6">
        <div class="grid gap-4 sm:grid-cols-3">
          <CampoTexto v-model="tituloAvaliacao" rotulo="Título da avaliação" obrigatorio />
          <CampoNumero v-model="notaMinima" rotulo="Nota mínima (0-100)" :minimo="0" :maximo="100" />
          <CampoNumero v-model="maxTentativas" rotulo="Máximo de tentativas" :minimo="1" :maximo="100" />
        </div>
        <div class="flex justify-between items-center">
          <h2 class="text-sm font-semibold text-texto">Questões</h2>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarQuestao">Adicionar questão</BotaoBase>
        </div>
        <div v-for="(q, qIdx) in questoes" :key="qIdx" class="space-y-3 rounded-xl border border-borda bg-canvas p-4">
          <CampoTexto v-model="q.enunciado" rotulo="Enunciado" obrigatorio />
          <div v-for="(op, oIdx) in q.opcoes" :key="oIdx" class="flex items-center gap-2">
            <input v-model="op.correta" type="checkbox" class="h-4 w-4 accent-[rgb(var(--cor-primaria))]" aria-label="Alternativa correta" />
            <div class="flex-1"><CampoTexto v-model="op.texto" :rotulo="`Alternativa ${oIdx + 1}`" rotulo-oculto /></div>
          </div>
        </div>
        <div class="flex justify-end">
          <BotaoBase :carregando="salvando" :desabilitado="!cursoId" @click="salvarAvaliacao">Salvar avaliação</BotaoBase>
        </div>
      </section>

      <section v-else class="space-y-4 rounded-xl border border-borda bg-superficie p-6">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-semibold text-texto">Regras de obrigatoriedade</h2>
          <BotaoBase variante="secundario" tamanho="sm" :icone="Plus" @click="adicionarObrigatoriedade">Adicionar regra</BotaoBase>
        </div>
        <div v-for="(ob, idx) in obrigatoriedades" :key="idx" class="grid gap-3 rounded-lg border border-borda bg-canvas p-4 sm:grid-cols-3">
          <CampoSelecao v-model="ob.cargo_id" rotulo="Cargo" :opcoes="cargos.map((c) => ({ valor: c.id, rotulo: c.nome }))" placeholder="Nenhum" />
          <CampoSelecao v-model="ob.departamento_id" rotulo="Departamento" :opcoes="departamentos.map((d) => ({ valor: d.id, rotulo: d.nome }))" placeholder="Nenhum" />
          <CampoNumero v-model="ob.prazo_dias" rotulo="Prazo (dias)" :minimo="1" :maximo="3650" />
        </div>
        <div class="flex justify-end">
          <BotaoBase :carregando="salvando" :desabilitado="!cursoId" @click="salvarObrigatoriedades">Salvar obrigatoriedades</BotaoBase>
        </div>
      </section>
    </div>
  </LayoutModulo>
</template>
