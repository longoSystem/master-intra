<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Download } from 'lucide-vue-next';
import {
  FormatoExportacao,
  SituacaoMatricula,
  type CursoResumoDto,
  type LinhaEquipeCapacitacaoDto,
  type PaginacaoMeta,
} from '@master-intra/contratos';
import BotaoBase from '@/componentes/base/BotaoBase.vue';
import CaixaSelecao from '@/componentes/base/CaixaSelecao.vue';
import CampoSelecao from '@/componentes/base/CampoSelecao.vue';
import EstadoCarregando from '@/componentes/base/EstadoCarregando.vue';
import EstadoErro from '@/componentes/base/EstadoErro.vue';
import EstadoVazio from '@/componentes/base/EstadoVazio.vue';
import EtiquetaStatus from '@/componentes/base/EtiquetaStatus.vue';
import TabelaDados, { type ColunaTabela } from '@/componentes/base/TabelaDados.vue';
import LayoutModulo from '@/componentes/layout/LayoutModulo.vue';
import { useMensagens } from '@/composables/useMensagens';
import { exportarEquipeCapacitacao, listarCursos, listarEquipeCapacitacao } from '@/servicos/capacitacao';
import { extrairErro } from '@/servicos/erros';
import { baixarArquivo } from '@/utils/arquivo';
import { formatarData } from '@/utils/formatacao';

const t = useMensagens();
const carregando = ref(true);
const erro = ref<string | null>(null);
const cursos = ref<CursoResumoDto[]>([]);
const linhas = ref<LinhaEquipeCapacitacaoDto[]>([]);
const paginacao = ref<PaginacaoMeta>({ pagina: 1, por_pagina: 20, total: 0, faixa_inicio: 0, faixa_fim: 0 });

const cursoId = ref<number | null>(null);
const situacao = ref<SituacaoMatricula | null>(null);
const apenasVencidos = ref(false);
const pagina = ref(1);

const colunas: ColunaTabela[] = [
  { chave: 'usuario', rotulo: 'Colaborador' },
  { chave: 'curso', rotulo: 'Curso' },
  { chave: 'situacao', rotulo: 'Situação' },
  { chave: 'progresso', rotulo: 'Progresso' },
  { chave: 'prazo', rotulo: 'Prazo' },
];

async function carregar(): Promise<void> {
  carregando.value = true;
  erro.value = null;
  try {
    const [resCursos, resEquipe] = await Promise.all([
      cursos.value.length === 0 ? listarCursos({ por_pagina: 100 }) : Promise.resolve(null),
      listarEquipeCapacitacao({
        pagina: pagina.value,
        por_pagina: 20,
        curso_id: cursoId.value ?? undefined,
        situacao: situacao.value ?? undefined,
        vencidos: apenasVencidos.value,
      }),
    ]);
    if (resCursos) cursos.value = resCursos.itens;
    linhas.value = resEquipe.itens;
    paginacao.value = resEquipe.paginacao;
  } catch (e) {
    erro.value = extrairErro(e).mensagem;
  } finally {
    carregando.value = false;
  }
}

async function exportar(): Promise<void> {
  const blob = await exportarEquipeCapacitacao({
    curso_id: cursoId.value ?? undefined,
    situacao: situacao.value ?? undefined,
    vencidos: apenasVencidos.value,
    formato: FormatoExportacao.XLSX,
  });
  baixarArquivo(blob, 'capacitacao-equipe.xlsx');
}

watch([cursoId, situacao, apenasVencidos, pagina], () => {
  void carregar();
});

onMounted(() => {
  void carregar();
});
</script>

<template>
  <LayoutModulo
    :titulo="t.capacitacao.equipe"
    :migalhas="[
      { rotulo: t.layout.inicio, para: '/' },
      { rotulo: t.capacitacao.titulo, para: '/capacitacao' },
      { rotulo: t.capacitacao.equipe },
    ]"
  >
    <template #acoes>
      <BotaoBase variante="secundario" :icone="Download" @click="exportar">Exportar</BotaoBase>
    </template>

    <div class="space-y-4">
      <div class="grid gap-3 rounded-xl border border-borda bg-superficie p-4 sm:grid-cols-3">
        <CampoSelecao
          v-model="cursoId"
          rotulo="Curso"
          :opcoes="cursos.map((c) => ({ valor: c.id, rotulo: c.nome }))"
          placeholder="Todos os cursos"
        />
        <CampoSelecao
          v-model="situacao"
          rotulo="Situação"
          :opcoes="Object.values(SituacaoMatricula).map((s) => ({ valor: s, rotulo: t.capacitacao.situacaoMatricula[s] }))"
          placeholder="Todas"
        />
        <div class="flex items-end">
          <CaixaSelecao v-model="apenasVencidos" rotulo="Somente obrigatórios vencidos" />
        </div>
      </div>

      <EstadoCarregando v-if="carregando" :linhas="5" />
      <EstadoErro v-else-if="erro" :mensagem="erro" @tentar="carregar" />
      <EstadoVazio v-else-if="linhas.length === 0" titulo="Nenhum registro de treinamento encontrado." />

      <TabelaDados
        v-else
        :colunas="colunas"
        :itens="linhas.map((l, idx) => ({ ...l, id: `${l.usuario.id}-${l.curso.id}-${idx}` }))"
        :paginacao="paginacao"
        legenda="Treinamentos da equipe"
        @pagina="(p) => (pagina = p)"
      >
        <template #celula-usuario="{ item }">{{ item.usuario.nome }}</template>
        <template #celula-curso="{ item }">{{ item.curso.nome }}</template>
        <template #celula-situacao="{ item }">
          <EtiquetaStatus
            :texto="item.vencida ? 'Vencido' : t.capacitacao.situacaoMatricula[item.situacao]"
            :tom="item.vencida ? 'perigo' : item.situacao === SituacaoMatricula.CONCLUIDO ? 'sucesso' : 'alerta'"
          />
        </template>
        <template #celula-progresso="{ item }">
          <span class="tabular-nums">{{ Math.round(item.progresso) }}%</span>
        </template>
        <template #celula-prazo="{ item }">
          <span class="tabular-nums">{{ item.prazo_em ? formatarData(item.prazo_em) : '-' }}</span>
        </template>
      </TabelaDados>
    </div>
  </LayoutModulo>
</template>
