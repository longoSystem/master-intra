import { ChaveImportacao, criarUsuarioEntradaSchema, limparDigitos, SituacaoUsuario, type Id } from '@master-intra/contratos';
import type { UsuarioRegistro } from './ports.js';

/** RN-ADM-03: inativação em massa acima deste percentual exige segunda aprovação. */
export const LIMITE_INATIVACAO_SEM_APROVACAO = 0.1;

const COLUNAS = ['nome', 'email', 'cpf', 'matricula', 'nascimento', 'admissao', 'ramal', 'telefone'] as const;
type Coluna = (typeof COLUNAS)[number];

const linhaSchema = criarUsuarioEntradaSchema.pick({
  nome: true,
  email: true,
  cpf: true,
  matricula: true,
  nascimento: true,
  admissao: true,
  ramal: true,
  telefone: true,
});

/** Linha válida do CSV; `undefined` = célula vazia (não altera o cadastro). */
export interface LinhaUsuarioCsv {
  linha: number;
  nome: string;
  email: string;
  cpf?: string;
  matricula?: string;
  nascimento?: string;
  admissao?: string;
  ramal?: string;
  telefone?: string;
}

export interface ErroLinha {
  linha: number;
  mensagens: string[];
}

export interface PlanoImportacao {
  inclusoes: LinhaUsuarioCsv[];
  alteracoes: { linha: LinhaUsuarioCsv; id: Id; campos: string[] }[];
  inativacoes: { id: Id; nome: string; email: string }[];
  erros: ErroLinha[];
  totalAtivos: number;
  exigeSegundaAprovacao: boolean;
}

/** Divide uma linha CSV respeitando aspas duplas ("" escapa aspas). */
export function dividir(linha: string, separador: string): string[] {
  const campos: string[] = [];
  let atual = '';
  let entreAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (entreAspas) {
      if (c === '"' && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else if (c === '"') entreAspas = false;
      else atual += c;
    } else if (c === '"') entreAspas = true;
    else if (c === separador) {
      campos.push(atual.trim());
      atual = '';
    } else atual += c;
  }
  campos.push(atual.trim());
  return campos;
}

/** Lê e valida o CSV (cabeçalho obrigatório com `nome` e `email`; separador `;` ou `,`). */
export function lerCsv(texto: string): { linhas: LinhaUsuarioCsv[]; erros: ErroLinha[] } {
  const brutas = texto.replace(/^\uFEFF/, '').split(/\r?\n/);
  const cabecalhoBruto = brutas[0] ?? '';
  const separador = cabecalhoBruto.includes(';') ? ';' : ',';
  const cabecalho = dividir(cabecalhoBruto, separador).map((c) => c.toLowerCase());
  const faltantes = (['nome', 'email'] as const).filter((c) => !cabecalho.includes(c));
  if (faltantes.length > 0) return { linhas: [], erros: [{ linha: 1, mensagens: [`Cabeçalho sem as colunas: ${faltantes.join(', ')}`] }] };

  const indices = new Map<Coluna, number>();
  for (const coluna of COLUNAS) {
    const i = cabecalho.indexOf(coluna);
    if (i >= 0) indices.set(coluna, i);
  }

  const linhas: LinhaUsuarioCsv[] = [];
  const erros: ErroLinha[] = [];
  brutas.slice(1).forEach((bruta, i) => {
    const numero = i + 2;
    if (bruta.trim() === '') return;
    const valores = dividir(bruta, separador);
    const celula = (coluna: Coluna): string | undefined => {
      const indice = indices.get(coluna);
      const valor = indice === undefined ? undefined : valores[indice];
      return valor === undefined || valor === '' ? undefined : valor;
    };
    const cpf = celula('cpf');
    const telefone = celula('telefone');
    const candidato = {
      nome: celula('nome') ?? '',
      email: celula('email') ?? '',
      cpf: cpf === undefined ? undefined : limparDigitos(cpf),
      matricula: celula('matricula'),
      nascimento: celula('nascimento'),
      admissao: celula('admissao'),
      ramal: celula('ramal'),
      telefone: telefone === undefined ? undefined : limparDigitos(telefone),
    };
    const resultado = linhaSchema.safeParse(candidato);
    if (!resultado.success) {
      erros.push({ linha: numero, mensagens: resultado.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`) });
      return;
    }
    const d = resultado.data;
    linhas.push({
      linha: numero,
      nome: d.nome,
      email: d.email,
      ...(d.cpf ? { cpf: d.cpf } : {}),
      ...(d.matricula ? { matricula: d.matricula } : {}),
      ...(d.nascimento ? { nascimento: d.nascimento } : {}),
      ...(d.admissao ? { admissao: d.admissao } : {}),
      ...(d.ramal ? { ramal: d.ramal } : {}),
      ...(d.telefone ? { telefone: d.telefone } : {}),
    });
  });
  return { linhas, erros };
}

function ativo(u: UsuarioRegistro): boolean {
  return (u.situacao === SituacaoUsuario.ATIVO || u.situacao === SituacaoUsuario.PRIMEIRO_ACESSO) && u.desligado_em === null;
}

/** Compara o CSV com o cadastro atual e monta o plano (sem efeitos colaterais). */
export function planejarImportacao(
  linhas: readonly LinhaUsuarioCsv[],
  errosLeitura: readonly ErroLinha[],
  existentes: readonly UsuarioRegistro[],
  opcoes: { chave: ChaveImportacao; inativarAusentes: boolean; atorId: Id; hashCpf: (cpf: string) => string },
): PlanoImportacao {
  const chaveDe = (l: LinhaUsuarioCsv): string | undefined => {
    if (opcoes.chave === ChaveImportacao.EMAIL) return l.email;
    if (opcoes.chave === ChaveImportacao.CPF) return l.cpf === undefined ? undefined : opcoes.hashCpf(l.cpf);
    return l.matricula;
  };
  const chaveExistente = (u: UsuarioRegistro): string | null =>
    opcoes.chave === ChaveImportacao.EMAIL ? u.email.toLowerCase() : opcoes.chave === ChaveImportacao.CPF ? u.cpfHash : u.matricula;

  const porChave = new Map<string, UsuarioRegistro>();
  for (const u of existentes) {
    const chave = chaveExistente(u);
    if (chave !== null) porChave.set(chave, u);
  }
  const porEmail = new Map(existentes.map((u) => [u.email.toLowerCase(), u]));

  const erros: ErroLinha[] = [...errosLeitura];
  const vistos = new Set<string>();
  const emailsVistos = new Set<string>();
  const tocados = new Set<Id>();
  const inclusoes: LinhaUsuarioCsv[] = [];
  const alteracoes: PlanoImportacao['alteracoes'] = [];

  for (const l of linhas) {
    const chave = chaveDe(l);
    if (chave === undefined) {
      erros.push({ linha: l.linha, mensagens: [`Coluna-chave ${opcoes.chave.toLowerCase()} vazia.`] });
      continue;
    }
    if (vistos.has(chave) || emailsVistos.has(l.email)) {
      erros.push({ linha: l.linha, mensagens: ['Registro duplicado no arquivo.'] });
      continue;
    }
    vistos.add(chave);
    emailsVistos.add(l.email);
    const atual = porChave.get(chave);
    const donoEmail = porEmail.get(l.email);
    if (donoEmail && donoEmail.id !== atual?.id) {
      erros.push({ linha: l.linha, mensagens: ['E-mail já usado por outro usuário.'] });
      continue;
    }
    if (!atual) {
      inclusoes.push(l);
      continue;
    }
    tocados.add(atual.id);
    const campos: string[] = [];
    if (l.nome !== atual.nome) campos.push('nome');
    if (l.email !== atual.email.toLowerCase()) campos.push('email');
    if (l.cpf !== undefined && opcoes.hashCpf(l.cpf) !== atual.cpfHash) campos.push('cpf');
    if (l.matricula !== undefined && l.matricula !== atual.matricula) campos.push('matricula');
    if (l.nascimento !== undefined && l.nascimento !== atual.nascimento) campos.push('nascimento');
    if (l.admissao !== undefined && l.admissao !== atual.admissao) campos.push('admissao');
    if (l.ramal !== undefined && l.ramal !== atual.ramal) campos.push('ramal');
    if (l.telefone !== undefined && l.telefone !== atual.telefone) campos.push('telefone');
    if (campos.length > 0) alteracoes.push({ linha: l, id: atual.id, campos });
  }

  const ativos = existentes.filter(ativo);
  const inativacoes = opcoes.inativarAusentes
    ? ativos.filter((u) => !tocados.has(u.id) && u.id !== opcoes.atorId).map((u) => ({ id: u.id, nome: u.nome, email: u.email }))
    : [];

  return {
    inclusoes,
    alteracoes,
    inativacoes,
    erros: erros.sort((a, b) => a.linha - b.linha),
    totalAtivos: ativos.length,
    exigeSegundaAprovacao: inativacoes.length > ativos.length * LIMITE_INATIVACAO_SEM_APROVACAO,
  };
}
