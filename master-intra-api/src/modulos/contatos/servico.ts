import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  EscopoContatos,
  ModuloCodigo,
  MotivoDuplicidade,
  salvarContatoExternoEntradaSchema,
  type ColaboradorContatoDto,
  type ColaboradorPainelDto,
  type ContatoExternoDto,
  type ContatoExternoSalvoDto,
  type DuplicidadeContatoDto,
  type ExportarContatosQuery,
  type Id,
  type ImportarContatosEntrada,
  type ListaColaboradoresDto,
  type ListarColaboradoresQuery,
  type ListarContatosExternosQuery,
  type ResultadoImportacaoContatosDto,
  type SalvarContatoExternoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { resolverOrdenacao } from '../../compartilhado/utilitarios/listagem.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ContatoExternoRegistro, FonteContatosExternos } from '../aniversariantes/ports.js';
import { dividir } from '../usuarios/importacaoCsv.js';
import type { ColaboradorRegistro, ColunaOrdenacaoContato, ContatoAgendaRegistro, DadosContatoAgenda, RepositorioAgenda, RepositorioDiretorio } from './ports.js';

const COLUNAS: readonly ColunaOrdenacaoContato[] = ['nome', 'organizacao', 'criado_em'];
const ENTIDADE = 'contatos_externos';
const NAO_ENCONTRADO = 'Contato não encontrado.';
const CAMPOS_CSV = ['tipo', 'nome', 'organizacao', 'cargo', 'email', 'telefone', 'celular', 'ramal', 'cidade', 'estado', 'observacoes', 'etiquetas'] as const;
const MAX_LINHAS_IMPORTACAO = 5_000;

export interface DependenciasServicoContatos {
  uow: UnidadeTrabalho;
  diretorio: RepositorioDiretorio;
  agenda: RepositorioAgenda;
  perfis: FontePerfilVisibilidade;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** RF-CTT-08: e-mail em minúsculas; telefones só com dígitos. */
export function normalizarEmail(email: string | null | undefined): string | null {
  const v = email?.trim().toLowerCase();
  return v ? v : null;
}
export function normalizarTelefone(telefone: string | null | undefined): string | null {
  const v = telefone?.replace(/\D/g, '');
  return v ? v : null;
}

function chaveDuplicidade(d: DadosContatoAgenda): string {
  return [normalizarEmail(d.email) ?? '', normalizarTelefone(d.telefone) ?? '', normalizarTelefone(d.celular) ?? ''].join('|').slice(0, 300);
}

function dadosDe(e: SalvarContatoExternoEntrada): DadosContatoAgenda {
  const complementares = e.dados_complementares && Object.keys(e.dados_complementares).length > 0 ? e.dados_complementares : null;
  return {
    tipo: e.tipo,
    nome: e.nome,
    organizacao: e.organizacao ?? null,
    cargo: e.cargo ?? null,
    email: normalizarEmail(e.email),
    telefone: normalizarTelefone(e.telefone),
    celular: normalizarTelefone(e.celular),
    ramal: e.ramal ?? null,
    endereco: e.endereco ?? null,
    cidade: e.cidade ?? null,
    estado: e.estado ?? null,
    observacoes: e.observacoes ?? null,
    etiquetas: [...new Set(e.etiquetas)],
    dadosComplementares: complementares,
    // RN-CTT-03: sem dados complementares não há finalidade a registrar.
    finalidadeComplementares: complementares ? (e.finalidade_complementares ?? null) : null,
  };
}

function contatoDto(c: ContatoAgendaRegistro): ContatoExternoDto {
  return {
    id: c.id,
    tipo: c.tipo,
    nome: c.nome,
    organizacao: c.organizacao,
    cargo: c.cargo,
    email: c.email,
    telefone: c.telefone,
    celular: c.celular,
    ramal: c.ramal,
    endereco: c.endereco,
    cidade: c.cidade,
    estado: c.estado,
    observacoes: c.observacoes,
    etiquetas: c.etiquetas,
    dados_complementares: c.dadosComplementares,
    finalidade_complementares: c.finalidadeComplementares,
    criado_em: c.criadoEm.toISOString(),
    atualizado_em: c.atualizadoEm.toISOString(),
  };
}

/** RN-CTT-01: o que o titular ocultou não sai da API. */
function colaboradorDto(c: ColaboradorRegistro): ColaboradorContatoDto {
  return {
    id: c.id,
    nome: c.nome,
    email: c.exibirEmail ? c.email : null,
    telefone: c.exibirTelefone ? c.telefone : null,
    ramal: c.ramal,
    avatar_chave: c.avatarChave,
    cargo: c.cargo,
    departamento: c.departamento,
    unidade: c.unidade,
  };
}

/** Contatos (RF-CTT-01..10, RN-CTT-01..03): guia de colaboradores + agenda externa. */
export class ServicoContatos {
  constructor(private readonly d: DependenciasServicoContatos) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private exigirGestao(ator: UsuarioAutenticado): void {
    if (!this.d.verificador.podeNoModulo(ator, ModuloCodigo.CTT, AcaoPermissao.GERENCIAR)) throw new ErroProibido();
  }

  // ------------------------------------------------------------------ guia de colaboradores

  /** RF-CTT-01/02/03: índice alfabético, escopo e filtros; RN-CTT-01 aplicado na serialização. */
  listarColaboradores(ator: UsuarioAutenticado, q: ListarColaboradoresQuery): Promise<ListaColaboradoresDto> {
    return this.executar(ator, async (ctx) => {
      const perfil = await this.d.perfis.perfil(ctx, ator.usuarioId);
      const vazio: ListaColaboradoresDto = { itens: [], paginacao: calcularPaginacaoMeta(q, 0), letras: [] };
      if (!perfil) return vazio;
      const escopo: { departamentoId?: Id; unidadeId?: Id } = {};
      if (q.escopo === EscopoContatos.MEU_DEPARTAMENTO) {
        if (perfil.departamentoId === null) return vazio;
        escopo.departamentoId = perfil.departamentoId;
      }
      if (q.escopo === EscopoContatos.MINHA_UNIDADE) {
        if (perfil.unidadeId === null) return vazio;
        escopo.unidadeId = perfil.unidadeId;
      }
      const r = await this.d.diretorio.listar(ctx, {
        escopo,
        letra: q.letra,
        nome: q.nome,
        email: q.email,
        palavraChave: q.palavra_chave,
        cargoId: q.cargo_id,
        departamentoId: q.departamento_id,
        unidadeId: q.unidade_id,
        pagina: q.pagina,
        por_pagina: q.por_pagina,
        direcao: q.direcao,
      });
      return { itens: r.itens.map(colaboradorDto), paginacao: calcularPaginacaoMeta(q, r.total), letras: r.letras };
    });
  }

  /** RF-CTT-04: painel lateral (inativo/desligado → 404). */
  painel(ator: UsuarioAutenticado, usuarioId: Id): Promise<ColaboradorPainelDto> {
    return this.executar(ator, async (ctx) => {
      const c = await this.d.diretorio.buscar(ctx, usuarioId);
      if (!c) throw new ErroNaoEncontrado('Colaborador não encontrado.');
      const aniversario = c.exibirAniversario && c.nascimento ? { dia: c.nascimento.getUTCDate(), mes: c.nascimento.getUTCMonth() + 1 } : null;
      return { ...colaboradorDto(c), superior: c.superior, aniversario };
    });
  }

  // ------------------------------------------------------------------ agenda externa

  private async duplicados(ctx: ContextoTransacao, d: DadosContatoAgenda, excetoId?: Id): Promise<DuplicidadeContatoDto[]> {
    const email = normalizarEmail(d.email);
    const telefones = [normalizarTelefone(d.telefone), normalizarTelefone(d.celular)].filter((t): t is string => t !== null);
    if (!email && telefones.length === 0) return [];
    const candidatos = await this.d.agenda.candidatosDuplicidade(ctx, email ? [email] : [], telefones);
    return candidatos
      .filter((c) => c.id !== excetoId)
      .map((c) => ({
        contato_id: c.id,
        nome: c.nome,
        motivo: email !== null && c.email === email ? MotivoDuplicidade.EMAIL : MotivoDuplicidade.TELEFONE,
      }));
  }

  listarAgenda(ator: UsuarioAutenticado, q: ListarContatosExternosQuery): Promise<ResultadoPaginado<ContatoExternoDto>> {
    return this.executar(ator, async (ctx) => {
      const r = await this.d.agenda.listar(ctx, {
        tipo: q.tipo,
        letra: q.letra,
        busca: q.busca,
        etiqueta: q.etiqueta,
        pagina: q.pagina,
        por_pagina: q.por_pagina,
        ordenarPor: resolverOrdenacao(q.ordenar_por, COLUNAS, 'nome'),
        direcao: q.direcao,
      });
      return { itens: r.itens.map(contatoDto), paginacao: calcularPaginacaoMeta(q, r.total) };
    });
  }

  detalharContato(ator: UsuarioAutenticado, id: Id): Promise<ContatoExternoDto> {
    return this.executar(ator, async (ctx) => {
      const c = await this.d.agenda.buscar(ctx, id);
      if (!c) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      return contatoDto(c);
    });
  }

  /** RF-CTT-06/08: salva e devolve o alerta de possível duplicidade (e-mail/telefone normalizados). */
  criarContato(ator: UsuarioAutenticado, entrada: SalvarContatoExternoEntrada, meta: MetadadosRequisicao): Promise<ContatoExternoSalvoDto> {
    this.exigirGestao(ator);
    const dados = dadosDe(entrada);
    return this.executar(ator, async (ctx) => {
      const duplicados = await this.duplicados(ctx, dados);
      const id = await this.d.agenda.criar(ctx, dados, chaveDuplicidade(dados));
      await this.auditar(ctx, meta, 'contato_externo.criar', id);
      const c = await this.d.agenda.buscar(ctx, id);
      if (!c) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      return { contato: contatoDto(c), duplicados };
    });
  }

  atualizarContato(ator: UsuarioAutenticado, id: Id, entrada: SalvarContatoExternoEntrada, meta: MetadadosRequisicao): Promise<ContatoExternoSalvoDto> {
    this.exigirGestao(ator);
    const dados = dadosDe(entrada);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.agenda.buscar(ctx, id))) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      const duplicados = await this.duplicados(ctx, dados, id);
      await this.d.agenda.atualizar(ctx, id, dados, chaveDuplicidade(dados));
      await this.auditar(ctx, meta, 'contato_externo.atualizar', id);
      const c = await this.d.agenda.buscar(ctx, id);
      if (!c) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      return { contato: contatoDto(c), duplicados };
    });
  }

  excluirContato(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      if (!(await this.d.agenda.buscar(ctx, id))) throw new ErroNaoEncontrado(NAO_ENCONTRADO);
      await this.d.agenda.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'contato_externo.excluir', id);
    });
  }

  /** RF-CTT-09/08: importa CSV validando cada linha; duplicidades são alertadas (e puladas por padrão). */
  importar(ator: UsuarioAutenticado, entrada: ImportarContatosEntrada, meta: MetadadosRequisicao): Promise<ResultadoImportacaoContatosDto> {
    this.exigirGestao(ator);
    const brutas = entrada.csv.replace(/^\uFEFF/, '').split(/\r?\n/);
    const cabecalho = brutas[0] ?? '';
    const separador = cabecalho.includes(';') ? ';' : ',';
    const colunas = dividir(cabecalho, separador).map((c) => c.toLowerCase());
    if (!colunas.includes('nome')) throw new ErroValidacao(undefined, { csv: ['Cabeçalho deve conter a coluna "nome"'] });
    if (brutas.length - 1 > MAX_LINHAS_IMPORTACAO) throw new ErroValidacao(undefined, { csv: [`Máximo de ${MAX_LINHAS_IMPORTACAO} linhas por importação`] });
    const resultado: ResultadoImportacaoContatosDto = { importados: 0, invalidos: [], duplicados: [] };
    return this.executar(ator, async (ctx) => {
      const vistosNoArquivo = new Map<string, { linha: number; nome: string }>();
      for (const [indice, bruta] of brutas.entries()) {
        if (indice === 0 || bruta.trim() === '') continue;
        const linha = indice + 1;
        const valores = dividir(bruta, separador);
        const campo = (nome: (typeof CAMPOS_CSV)[number]): string | undefined => {
          const i = colunas.indexOf(nome);
          const v = i >= 0 ? valores[i]?.trim() : undefined;
          return v ? v : undefined;
        };
        const parse = salvarContatoExternoEntradaSchema.safeParse({
          tipo: campo('tipo')?.toUpperCase(),
          nome: campo('nome'),
          organizacao: campo('organizacao'),
          cargo: campo('cargo'),
          email: campo('email'),
          telefone: normalizarTelefone(campo('telefone')) ?? undefined,
          celular: normalizarTelefone(campo('celular')) ?? undefined,
          ramal: campo('ramal'),
          cidade: campo('cidade'),
          estado: campo('estado'),
          observacoes: campo('observacoes'),
          etiquetas: (campo('etiquetas') ?? '').split('|').map((e) => e.trim()).filter((e) => e !== ''),
        });
        if (!parse.success) {
          resultado.invalidos.push({ linha, erros: parse.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
          continue;
        }
        const dados = dadosDe(parse.data);
        const dup = await this.duplicados(ctx, dados);
        const chaves = [normalizarEmail(dados.email), normalizarTelefone(dados.telefone), normalizarTelefone(dados.celular)].filter((c): c is string => c !== null);
        const repetidaNoArquivo = chaves.map((c) => vistosNoArquivo.get(c)).find((v) => v !== undefined);
        const importar = entrada.importar_duplicados || (dup.length === 0 && !repetidaNoArquivo);
        for (const x of dup) resultado.duplicados.push({ ...x, linha, importado: importar });
        if (!importar) {
          if (dup.length === 0 && repetidaNoArquivo) resultado.invalidos.push({ linha, erros: [`Duplicado da linha ${repetidaNoArquivo.linha} do arquivo`] });
          continue;
        }
        for (const c of chaves) vistosNoArquivo.set(c, { linha, nome: dados.nome });
        await this.d.agenda.criar(ctx, dados, chaveDuplicidade(dados));
        resultado.importados++;
      }
      await this.auditar(ctx, meta, 'contato_externo.importar', 0);
      return resultado;
    });
  }

  /** RF-CTT-09: exportação da agenda (fórmulas neutralizadas pelo utilitário de planilha). */
  exportar(ator: UsuarioAutenticado, q: ExportarContatosQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    this.exigirGestao(ator);
    return this.executar(ator, async (ctx) => {
      const linhas = await this.d.agenda.todos(ctx, q.tipo);
      await this.auditar(ctx, meta, 'contato_externo.exportar', 0);
      const col = (titulo: string, valor: (c: ContatoAgendaRegistro) => string | null) => ({ titulo, valor });
      return exportarPlanilha(q.formato, 'Contatos', [
        col('tipo', (c) => c.tipo),
        col('nome', (c) => c.nome),
        col('organizacao', (c) => c.organizacao),
        col('cargo', (c) => c.cargo),
        col('email', (c) => c.email),
        col('telefone', (c) => c.telefone),
        col('celular', (c) => c.celular),
        col('ramal', (c) => c.ramal),
        col('cidade', (c) => c.cidade),
        col('estado', (c) => c.estado),
        col('observacoes', (c) => c.observacoes),
        col('etiquetas', (c) => c.etiquetas.join('|')),
      ], linhas);
    });
  }
}

/** Port da Wave 06 (RF-ANI): aniversários de contatos externos vindos dos dados complementares. */
export class FonteAniversariosAgenda implements FonteContatosExternos {
  constructor(private readonly agenda: RepositorioAgenda) {}

  async aniversarios(ctx: ContextoTransacao): Promise<ContatoExternoRegistro[]> {
    const todos = await this.agenda.todos(ctx);
    return todos.flatMap((c) => {
      const a = c.dadosComplementares?.aniversario;
      return a ? [{ id: c.id, nome: c.nome, organizacao: c.organizacao, dia: a.dia, mes: a.mes }] : [];
    });
  }
}
