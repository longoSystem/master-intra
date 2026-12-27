import {
  OperadorCondicao,
  TipoCampoFormulario,
  TipoResponsavelEtapa,
  type CampoFluxoEntrada,
  type EtapaFluxoEntrada,
} from '@master-intra/contratos';

/** Reordena uma lista de forma imutável (usado por teclado e arraste no construtor visual). */
export function reordenarLista<T>(lista: readonly T[], origem: number, destino: number): T[] {
  if (origem === destino || origem < 0 || destino < 0 || origem >= lista.length || destino >= lista.length) {
    return [...lista];
  }
  const copia = [...lista];
  const [movido] = copia.splice(origem, 1);
  if (movido === undefined) return [...lista];
  copia.splice(destino, 0, movido);
  return copia;
}

/** Gera chave `snake_case` válida para o contrato (`^[a-z][a-z0-9_]{0,59}$`) evitando duplicidades. */
export function gerarChaveUnica(base: string, existentes: readonly string[], prefixo = 'item'): string {
  const normalizado = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  let candidato = normalizado && /^[a-z]/.test(normalizado) ? normalizado.slice(0, 50) : `${prefixo}_${normalizado || '1'}`;
  if (!existentes.includes(candidato)) return candidato;
  let indice = 2;
  while (existentes.includes(`${candidato}_${indice}`)) indice++;
  return `${candidato}_${indice}`.slice(0, 60);
}

export function criarCampoRascunho(existentes: readonly CampoFluxoEntrada[]): CampoFluxoEntrada {
  const chave = gerarChaveUnica('campo', existentes.map((c) => c.chave), 'campo');
  return {
    chave,
    rotulo: `Novo campo ${existentes.length + 1}`,
    tipo: TipoCampoFormulario.TEXTO,
    obrigatorio: false,
    ajuda: null,
    opcoes: null,
    condicao_exibicao: null,
  };
}

export function criarEtapaRascunho(existentes: readonly EtapaFluxoEntrada[]): EtapaFluxoEntrada {
  const chave = gerarChaveUnica('etapa', existentes.map((e) => e.chave), 'etapa');
  return {
    chave,
    nome: `Etapa ${existentes.length + 1}`,
    descricao: null,
    tipo_responsavel: TipoResponsavelEtapa.SUPERIOR,
    responsavel_id: null,
    prazo_horas_uteis: 24,
    regras_desvio: [],
  };
}

export function criarCondicaoPadrao(chaveCampo: string) {
  return {
    campo: chaveCampo,
    operador: OperadorCondicao.IGUAL,
    valor: '',
  };
}

export function validarDefinicaoConstrutor(
  etapas: readonly EtapaFluxoEntrada[],
  campos: readonly CampoFluxoEntrada[],
): string | null {
  if (etapas.length === 0) return 'Adicione ao menos uma etapa ao fluxo antes de publicar.';
  const chavesEtapas = new Set<string>();
  for (const etapa of etapas) {
    if (!etapa.nome.trim()) return 'Todas as etapas precisam de um nome.';
    if (chavesEtapas.has(etapa.chave)) return `Chave de etapa repetida: ${etapa.chave}.`;
    chavesEtapas.add(etapa.chave);
    if (etapa.tipo_responsavel !== TipoResponsavelEtapa.SUPERIOR && etapa.responsavel_id === null) {
      return `Informe o responsável da etapa "${etapa.nome}".`;
    }
  }
  const chavesCampos = new Set<string>();
  for (const campo of campos) {
    if (!campo.rotulo.trim()) return 'Todos os campos precisam de um rótulo.';
    if (chavesCampos.has(campo.chave)) return `Chave de campo repetida: ${campo.chave}.`;
    chavesCampos.add(campo.chave);
    if (
      (campo.tipo === TipoCampoFormulario.LISTA || campo.tipo === TipoCampoFormulario.MULTIPLA_ESCOLHA) &&
      (!campo.opcoes || campo.opcoes.length === 0)
    ) {
      return `Informe ao menos uma opção para o campo "${campo.rotulo}".`;
    }
  }
  return null;
}
