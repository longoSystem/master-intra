import type { DepartamentoDto } from '@master-intra/contratos';

export interface LinhaArvore {
  readonly departamento: DepartamentoDto;
  readonly nivel: number;
  readonly filhos: number;
  readonly expandido: boolean;
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Agrupa por superior; departamentos cujo superior não está na lista viram raiz. */
function porSuperior(deps: readonly DepartamentoDto[]): Map<number | null, DepartamentoDto[]> {
  const ids = new Set(deps.map((d) => d.id));
  const mapa = new Map<number | null, DepartamentoDto[]>();
  for (const d of deps) {
    const chave = d.superior_id !== null && ids.has(d.superior_id) ? d.superior_id : null;
    const lista = mapa.get(chave) ?? [];
    lista.push(d);
    mapa.set(chave, lista);
  }
  for (const lista of mapa.values()) lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return mapa;
}

/**
 * RF-EST-02: achata a árvore em linhas visíveis (ordem de leitura).
 * Com busca, mostra quem casa e seus ancestrais, todos expandidos.
 */
export function montarLinhasArvore(deps: readonly DepartamentoDto[], expandidos: ReadonlySet<number>, busca = ''): LinhaArvore[] {
  const filhos = porSuperior(deps);
  const termo = normalizar(busca.trim());
  const visiveis = new Set<number>();

  if (termo) {
    const marcar = (d: DepartamentoDto): boolean => {
      const descendenteCasa = (filhos.get(d.id) ?? []).map(marcar).some(Boolean);
      const casa = normalizar(`${d.nome} ${d.sigla ?? ''}`).includes(termo);
      if (casa || descendenteCasa) visiveis.add(d.id);
      return casa || descendenteCasa;
    };
    (filhos.get(null) ?? []).forEach(marcar);
  }

  const linhas: LinhaArvore[] = [];
  const visitar = (d: DepartamentoDto, nivel: number): void => {
    if (termo && !visiveis.has(d.id)) return;
    const sub = (filhos.get(d.id) ?? []).filter((f) => !termo || visiveis.has(f.id));
    const expandido = termo ? true : expandidos.has(d.id);
    linhas.push({ departamento: d, nivel, filhos: sub.length, expandido });
    if (expandido) sub.forEach((f) => visitar(f, nivel + 1));
  };
  (filhos.get(null) ?? []).forEach((d) => visitar(d, 0));
  return linhas;
}

/** Ids do departamento e de todos os seus descendentes (não podem ser escolhidos como superior). */
export function idsDescendentes(deps: readonly DepartamentoDto[], id: number): Set<number> {
  const filhos = porSuperior(deps);
  const ids = new Set<number>([id]);
  const pilha = [id];
  while (pilha.length) {
    const atual = pilha.pop() as number;
    for (const f of filhos.get(atual) ?? []) {
      if (!ids.has(f.id)) {
        ids.add(f.id);
        pilha.push(f.id);
      }
    }
  }
  return ids;
}
