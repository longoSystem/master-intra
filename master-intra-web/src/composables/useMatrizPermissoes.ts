import { computed, ref, type Ref } from 'vue';
import type { AcaoPermissao, EscopoPermissao, ModuloCodigo, PermissaoCatalogoDto } from '@master-intra/contratos';

export const ORDEM_ACOES: readonly AcaoPermissao[] = ['VISUALIZAR', 'CRIAR', 'GERENCIAR', 'APROVAR', 'PROPRIOS'];

export interface LinhaMatriz {
  readonly chave: string;
  readonly modulo: ModuloCodigo;
  readonly recurso: string;
  readonly escopo: EscopoPermissao;
  /** Código da permissão por ação; ausente quando a combinação não existe no catálogo. */
  readonly celulas: Readonly<Partial<Record<AcaoPermissao, PermissaoCatalogoDto>>>;
}

/** Agrupa o catálogo em linhas módulo/recurso/alcance × colunas de ação. */
export function montarLinhas(catalogo: readonly PermissaoCatalogoDto[]): LinhaMatriz[] {
  const mapa = new Map<string, { modulo: ModuloCodigo; recurso: string; escopo: EscopoPermissao; celulas: Partial<Record<AcaoPermissao, PermissaoCatalogoDto>> }>();
  for (const p of catalogo) {
    const chave = `${p.modulo}|${p.recurso}|${p.escopo}`;
    const linha = mapa.get(chave) ?? { modulo: p.modulo, recurso: p.recurso, escopo: p.escopo, celulas: {} };
    linha.celulas[p.acao] = p;
    mapa.set(chave, linha);
  }
  return [...mapa.entries()]
    .map(([chave, l]) => ({ chave, ...l }))
    .sort((a, b) => a.modulo.localeCompare(b.modulo) || a.recurso.localeCompare(b.recurso) || a.escopo.localeCompare(b.escopo));
}

/** Estado editável da matriz de um perfil (RF-ADM-03) com contagem de alterações pendentes. */
export function useMatrizPermissoes(catalogo: Ref<readonly PermissaoCatalogoDto[]>) {
  const original = ref<ReadonlySet<string>>(new Set());
  const marcadas = ref<Set<string>>(new Set());
  const filtroModulo = ref<ModuloCodigo | null>(null);

  const linhas = computed(() => montarLinhas(catalogo.value));
  const linhasVisiveis = computed(() => (filtroModulo.value ? linhas.value.filter((l) => l.modulo === filtroModulo.value) : linhas.value));
  const modulos = computed(() => [...new Set(linhas.value.map((l) => l.modulo))]);
  const acoesPresentes = computed(() => ORDEM_ACOES.filter((a) => linhas.value.some((l) => l.celulas[a])));
  const pendentes = computed(() => {
    let total = 0;
    for (const c of marcadas.value) if (!original.value.has(c)) total += 1;
    for (const c of original.value) if (!marcadas.value.has(c)) total += 1;
    return total;
  });

  function carregar(codigos: readonly string[]): void {
    original.value = new Set(codigos);
    marcadas.value = new Set(codigos);
  }

  function alternar(codigo: string): void {
    const novo = new Set(marcadas.value);
    if (novo.has(codigo)) novo.delete(codigo);
    else novo.add(codigo);
    marcadas.value = novo;
  }

  function descartar(): void {
    marcadas.value = new Set(original.value);
  }

  const selecionadas = computed(() => [...marcadas.value].sort());

  return { linhas, linhasVisiveis, modulos, acoesPresentes, filtroModulo, marcadas, pendentes, selecionadas, carregar, alternar, descartar };
}
