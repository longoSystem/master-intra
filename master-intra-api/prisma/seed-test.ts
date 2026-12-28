import { argon2id, hash } from 'argon2';
import type { CodigoModulo, CodigoPerfilAcesso, EscopoConcessaoFicha, PrismaClient, SituacaoUsuario } from '@prisma/client';
import { config } from 'dotenv';
import { caminhoEnvRaiz } from '../src/config/ambiente.js';
import { criarClientePrisma } from '../src/compartilhado/bancoDados/clientePrisma.js';
import { definirContextoRls, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { CifraCamposAesGcm } from '../src/compartilhado/utilitarios/cifraCampos.js';
import { ProvisionarEmpresa } from '../src/modulos/admin/provisionamento/provisionarEmpresa.js';
import { RepositorioProvisionamentoEmpresaPrisma } from '../src/modulos/admin/provisionamento/repositorioProvisionamentoPrisma.js';
import { atualizarEmpresasFase2 } from './atualizarEmpresasFase2.js';
import { atualizarEmpresasFase3 } from './atualizarEmpresasFase3.js';
import { semearCenarios, type EmpresaCenario } from './cenariosTeste.js';
import { popularFase2, verificarIsolamentoFase2 } from './massaFase2.js';
import { popularFase3, verificarIsolamentoFase3 } from './massaFase3.js';
import { semearCatalogos } from './semearCatalogos.js';

/**
 * Seed de TESTE (somente ambiente local). Cria duas empresas fictícias e ~30
 * usuários `@*.teste.invalid`. Idempotente: empresas já populadas são ignoradas.
 * A senha vem exclusivamente da variável SEED_TEST_PASSWORD (hash Argon2id).
 * Os dados atendem a `prisma/sql/99_teste_isolamento_rls.sql`.
 */
config({ path: caminhoEnvRaiz, quiet: true });

const DIA_MS = 24 * 60 * 60 * 1000;

type ChaveUnidade = 'matriz' | 'filial1' | 'filial2';

interface UsuarioTeste {
  chave: string;
  nome: string;
  perfis: readonly CodigoPerfilAcesso[];
  departamento: string;
  cargo: string;
  unidade: ChaveUnidade;
  unidadesExtras?: readonly ChaveUnidade[];
  superior?: string;
  situacao?: SituacaoUsuario;
  externo?: boolean;
  exigeTrocaSenha?: boolean;
  moduloAdministrado?: CodigoModulo;
}

interface ConcessaoTeste {
  autorizado: string;
  escopo: EscopoConcessaoFicha;
  concedidoHaDias: number;
  expiraEmDias?: number;
  revogada?: boolean;
}

interface EmpresaTeste {
  slug: string;
  nome: string;
  dominio: string;
  limiteUnidades: number;
  filiais: readonly { chave: ChaveUnidade; nome: string; cidade: string; uf: string }[];
  usuarios: readonly UsuarioTeste[];
  titularFicha: string;
  concessoes: readonly ConcessaoTeste[];
}

const DEPARTAMENTOS: readonly { nome: string; sigla: string; superior?: string }[] = [
  { nome: 'Diretoria', sigla: 'DIR' },
  { nome: 'Gente e Gestão', sigla: 'GG', superior: 'Diretoria' },
  { nome: 'Desenvolvimento de Pessoas', sigla: 'DP', superior: 'Gente e Gestão' },
  { nome: 'Comunicação Interna', sigla: 'COM', superior: 'Diretoria' },
  { nome: 'Operações', sigla: 'OPE', superior: 'Diretoria' },
  { nome: 'Tecnologia', sigla: 'TEC', superior: 'Operações' },
  { nome: 'Privacidade e Conformidade', sigla: 'PRV', superior: 'Diretoria' },
];

const CARGOS: readonly string[] = ['Diretor(a)', 'Gerente', 'Analista', 'Assistente', 'Consultor(a) externo(a)'];

function usuariosBase(sufixo: string, multiunidade: boolean): UsuarioTeste[] {
  const f1: ChaveUnidade = multiunidade ? 'filial1' : 'matriz';
  const f2: ChaveUnidade = multiunidade ? 'filial2' : 'matriz';
  const todas: readonly ChaveUnidade[] = multiunidade ? ['filial1', 'filial2'] : [];
  return [
    { chave: 'diretoria', nome: `Diretoria ${sufixo}`, perfis: ['DIRETORIA'], departamento: 'Diretoria', cargo: 'Diretor(a)', unidade: 'matriz', unidadesExtras: todas },
    { chave: 'admin.geral', nome: `Administração Geral ${sufixo}`, perfis: ['ADMIN_GERAL'], departamento: 'Tecnologia', cargo: 'Gerente', unidade: 'matriz', unidadesExtras: todas, superior: 'diretoria' },
    { chave: 'gestor', nome: `Gestão de Operações ${sufixo}`, perfis: ['GESTOR'], departamento: 'Operações', cargo: 'Gerente', unidade: 'matriz', unidadesExtras: todas, superior: 'diretoria' },
    { chave: 'rh', nome: `Gente e Gestão ${sufixo}`, perfis: ['RH'], departamento: 'Desenvolvimento de Pessoas', cargo: 'Analista', unidade: 'matriz', superior: 'diretoria' },
    { chave: 'comunicacao', nome: `Comunicação Interna ${sufixo}`, perfis: ['COMUNICACAO'], departamento: 'Comunicação Interna', cargo: 'Analista', unidade: 'matriz', superior: 'diretoria' },
    { chave: 'admin.modulo', nome: `Administração de Notícias ${sufixo}`, perfis: ['ADMIN_MODULO'], moduloAdministrado: 'NTC', departamento: 'Comunicação Interna', cargo: 'Analista', unidade: f1, superior: 'comunicacao' },
    { chave: 'dpo', nome: `Encarregado de Dados ${sufixo}`, perfis: ['DPO'], departamento: 'Privacidade e Conformidade', cargo: 'Analista', unidade: 'matriz', superior: 'diretoria' },
    { chave: 'colaborador', nome: `Colaboração Geral ${sufixo}`, perfis: [], departamento: 'Operações', cargo: 'Assistente', unidade: f1, superior: 'gestor' },
    { chave: 'externo', nome: `Consultoria Externa ${sufixo}`, perfis: ['EXTERNO'], externo: true, departamento: 'Tecnologia', cargo: 'Consultor(a) externo(a)', unidade: f2 },
    { chave: 'inativo', nome: `Conta Inativa ${sufixo}`, perfis: [], situacao: 'INATIVO', departamento: 'Operações', cargo: 'Assistente', unidade: f2, superior: 'gestor' },
    { chave: 'troca.senha', nome: `Primeiro Acesso ${sufixo}`, perfis: [], situacao: 'PRIMEIRO_ACESSO', exigeTrocaSenha: true, departamento: 'Tecnologia', cargo: 'Assistente', unidade: f1, superior: 'admin.geral' },
    { chave: 'titular.ficha', nome: `Titular da Ficha ${sufixo}`, perfis: [], departamento: 'Operações', cargo: 'Analista', unidade: 'matriz', superior: 'gestor' },
    { chave: 'concessao.valida', nome: `Concessão Válida ${sufixo}`, perfis: [], departamento: 'Operações', cargo: 'Assistente', unidade: 'matriz', superior: 'gestor' },
    { chave: 'concessao.revogada', nome: `Concessão Revogada ${sufixo}`, perfis: [], departamento: 'Operações', cargo: 'Assistente', unidade: f2, superior: 'gestor' },
    { chave: 'concessao.expirada', nome: `Concessão Expirada ${sufixo}`, perfis: [], departamento: 'Operações', cargo: 'Assistente', unidade: f1, superior: 'gestor' },
  ];
}

const CONCESSOES: readonly ConcessaoTeste[] = [
  { autorizado: 'concessao.valida', escopo: 'AMBOS', concedidoHaDias: 2, expiraEmDias: 30 },
  { autorizado: 'concessao.revogada', escopo: 'FICHA', concedidoHaDias: 5, revogada: true },
  { autorizado: 'concessao.expirada', escopo: 'FICHA', concedidoHaDias: 10, expiraEmDias: -1 },
];

const EMPRESAS: readonly EmpresaTeste[] = [
  {
    slug: 'empresa-a-teste',
    nome: 'Empresa A (teste)',
    dominio: 'a.teste.invalid',
    limiteUnidades: 1,
    filiais: [],
    usuarios: usuariosBase('A', false),
    titularFicha: 'titular.ficha',
    concessoes: CONCESSOES,
  },
  {
    slug: 'empresa-b-teste',
    nome: 'Empresa B (teste)',
    dominio: 'b.teste.invalid',
    limiteUnidades: 3,
    filiais: [
      { chave: 'filial1', nome: 'Filial Norte', cidade: 'Belém', uf: 'PA' },
      { chave: 'filial2', nome: 'Filial Sul', cidade: 'Curitiba', uf: 'PR' },
    ],
    usuarios: usuariosBase('B', true),
    titularFicha: 'titular.ficha',
    concessoes: CONCESSOES,
  },
];

function obter<V>(mapa: ReadonlyMap<string, V>, chave: string, rotulo: string): V {
  const valor = mapa.get(chave);
  if (valor === undefined) throw new Error(`${rotulo} não encontrado(a): ${chave}`);
  return valor;
}

function validarGuardas(): { senha: string; chaveCifra: string } {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed-test recusado: NODE_ENV=production.');
  }
  if (!process.argv.includes('--confirm-local')) {
    throw new Error('seed-test recusado: informe --confirm-local para confirmar o uso em ambiente local.');
  }
  const senha = process.env.SEED_TEST_PASSWORD ?? '';
  if (senha.length < 12) {
    throw new Error('seed-test recusado: defina SEED_TEST_PASSWORD (mínimo 12 caracteres) no .env da raiz.');
  }
  const chaveCifra = process.env.FIELD_ENCRYPTION_KEY ?? '';
  if (!/^[0-9a-fA-F]{64}$/.test(chaveCifra)) {
    throw new Error('seed-test recusado: FIELD_ENCRYPTION_KEY ausente ou inválida (64 hex).');
  }
  return { senha, chaveCifra };
}

async function popularEmpresa(
  tx: ClienteTransacao,
  empresaId: number,
  empresa: EmpresaTeste,
  hashes: ReadonlyMap<string, string>,
  cifra: CifraCamposAesGcm,
): Promise<number> {
  await definirContextoRls(tx, empresaId);

  if ((await tx.usuario.count()) > 0) return 0;

  const matriz = await tx.unidade.findFirstOrThrow({ where: { tipo: 'MATRIZ', excluido_em: null }, select: { id: true } });
  const unidades = new Map<string, number>([['matriz', matriz.id]]);
  for (const f of empresa.filiais) {
    const filial = await tx.unidade.create({
      data: { empresa_id: empresaId, tipo: 'FILIAL', matriz_id: matriz.id, nome: f.nome, cidade: f.cidade, uf: f.uf },
      select: { id: true },
    });
    unidades.set(f.chave, filial.id);
  }

  const departamentos = new Map<string, number>();
  for (const d of DEPARTAMENTOS) {
    const criado = await tx.departamento.create({
      data: {
        empresa_id: empresaId,
        nome: d.nome,
        sigla: d.sigla,
        superior_id: d.superior === undefined ? null : obter(departamentos, d.superior, 'Departamento'),
      },
      select: { id: true },
    });
    departamentos.set(d.nome, criado.id);
  }

  const cargos = new Map<string, number>();
  for (const nome of CARGOS) {
    const criado = await tx.cargo.create({ data: { empresa_id: empresaId, nome }, select: { id: true } });
    cargos.set(nome, criado.id);
  }

  const perfis = new Map(
    (await tx.perfilAcesso.findMany({ select: { id: true, codigo: true } })).map((p) => [p.codigo, p.id]),
  );

  const usuarios = new Map<string, number>();
  for (const [indice, u] of empresa.usuarios.entries()) {
    const unidadeId = obter(unidades, u.unidade, 'Unidade');
    const criado = await tx.usuario.create({
      data: {
        empresa_id: empresaId,
        nome: u.nome,
        email: `${u.chave}@${empresa.dominio}`,
        matricula: `T${String(indice + 1).padStart(4, '0')}`,
        situacao: u.situacao ?? 'ATIVO',
        externo: u.externo ?? false,
        unidade_id: unidadeId,
        departamento_id: obter(departamentos, u.departamento, 'Departamento'),
        cargo_id: obter(cargos, u.cargo, 'Cargo'),
        superior_id: u.superior === undefined ? null : obter(usuarios, u.superior, 'Superior'),
        admissao: new Date(Date.UTC(2024, indice % 12, 1 + (indice % 27))),
        nascimento: new Date(Date.UTC(1980 + (indice % 20), (indice * 5) % 12, 1 + ((indice * 7) % 27))),
      },
      select: { id: true },
    });
    usuarios.set(u.chave, criado.id);

    const acessos = new Set<ChaveUnidade>([u.unidade, ...(u.unidadesExtras ?? [])]);
    await tx.usuarioUnidade.createMany({
      data: [...acessos].map((chave) => ({
        empresa_id: empresaId,
        usuario_id: criado.id,
        unidade_id: obter(unidades, chave, 'Unidade'),
      })),
    });

    // RLS: a credencial só pode ser gravada no contexto do próprio usuário.
    await definirContextoRls(tx, empresaId, { usuarioId: criado.id });
    await tx.credencialUsuario.create({
      data: {
        empresa_id: empresaId,
        usuario_id: criado.id,
        senha_hash: obter(hashes, `${empresa.slug}/${u.chave}`, 'Hash'),
        exige_troca_senha: u.exigeTrocaSenha ?? false,
      },
      select: { id: true },
    });

    const codigos: CodigoPerfilAcesso[] = u.externo ? [...u.perfis] : ['COLABORADOR', ...u.perfis];
    await tx.usuarioPerfil.createMany({
      data: codigos.map((codigo) => ({
        empresa_id: empresaId,
        usuario_id: criado.id,
        perfil_id: obter(perfis, codigo, 'Perfil'),
        modulo: codigo === 'ADMIN_MODULO' ? (u.moduloAdministrado ?? null) : null,
      })),
    });
  }

  // Ficha médica e concessões só podem ser gravadas pelo próprio titular (RLS).
  const titularId = obter(usuarios, empresa.titularFicha, 'Titular');
  await definirContextoRls(tx, empresaId, { usuarioId: titularId });
  // Mesmo formato do repositório da ficha: JSON com cada campo cifrado separadamente.
  const cifrarCampos = (campos: Record<string, string>) =>
    Buffer.from(JSON.stringify(Object.fromEntries(Object.entries(campos).map(([chave, valor]) => [chave, cifra.cifrar(valor)]))), 'utf8');
  await tx.fichaMedica.createMany({
    data: [{ empresa_id: empresaId, usuario_id: titularId, dados_cifrados: cifrarCampos({ peso_kg: '70', altura_cm: '170', grupo_sanguineo: 'O+' }) }],
  });
  await tx.contatoEmergencia.createMany({
    data: [{ empresa_id: empresaId, usuario_id: titularId, ordem: 0, dados_cifrados: cifrarCampos({ nome: 'Contato Fictício', telefone: '11900000000' }) }],
  });
  const agora = Date.now();
  await tx.autorizacaoFichaMedica.createMany({
    data: empresa.concessoes.map((c) => ({
      empresa_id: empresaId,
      titular_id: titularId,
      autorizado_id: obter(usuarios, c.autorizado, 'Autorizado'),
      escopo: c.escopo,
      concedido_em: new Date(agora - c.concedidoHaDias * DIA_MS),
      expira_em: c.expiraEmDias === undefined ? null : new Date(agora + c.expiraEmDias * DIA_MS),
      revogado_em: c.revogada ? new Date(agora - DIA_MS) : null,
    })),
  });

  return usuarios.size;
}

async function semearEmpresa(
  prisma: PrismaClient,
  empresa: EmpresaTeste,
  hashes: ReadonlyMap<string, string>,
  cifra: CifraCamposAesGcm,
): Promise<EmpresaCenario> {
  const repositorio = new RepositorioProvisionamentoEmpresaPrisma(prisma);
  if (!(await repositorio.slugEmUso(empresa.slug))) {
    await new ProvisionarEmpresa(repositorio).executar({
      nome: empresa.nome,
      slug: empresa.slug,
      limite_unidades: empresa.limiteUnidades,
    });
  }
  const identificador = await prisma.empresaIdentificador.findUniqueOrThrow({
    where: { slug: empresa.slug },
    select: { empresa_id: true },
  });
  const criados = await prisma.$transaction(
    (tx) => popularEmpresa(tx, identificador.empresa_id, empresa, hashes, cifra),
    { timeout: 60_000 },
  );
  console.log(criados > 0 ? `${empresa.slug}: ${criados} usuários criados.` : `${empresa.slug}: já populada; ignorada.`);
  return { empresaId: identificador.empresa_id, slug: empresa.slug, dominio: empresa.dominio };
}

async function principal(): Promise<void> {
  const { senha, chaveCifra } = validarGuardas();
  const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Defina DATABASE_MIGRATION_URL (ou DATABASE_URL) no .env da raiz.');

  const cifra = new CifraCamposAesGcm(chaveCifra);
  const hashes = new Map<string, string>();
  for (const empresa of EMPRESAS) {
    for (const u of empresa.usuarios) {
      hashes.set(`${empresa.slug}/${u.chave}`, await hash(senha, { type: argon2id }));
    }
  }

  const semeadas: EmpresaCenario[] = [];
  const prisma = criarClientePrisma(url);
  try {
    await semearCatalogos(prisma);
    await atualizarEmpresasFase2(prisma);
    await atualizarEmpresasFase3(prisma);
    for (const empresa of EMPRESAS) semeadas.push(await semearEmpresa(prisma, empresa, hashes, cifra));
    for (const empresa of semeadas) {
      const criada = await prisma.$transaction((tx) => popularFase2(tx, empresa, cifra), { timeout: 60_000 });
      console.log(`${empresa.slug}: massa da Fase 2 ${criada ? 'criada' : 'já existente; ignorada'}.`);
      const criada3 = await prisma.$transaction((tx) => popularFase3(tx, empresa, cifra), { timeout: 60_000 });
      console.log(`${empresa.slug}: massa da Fase 3 ${criada3 ? 'criada' : 'já existente; ignorada'}.`);
    }
    await verificarIsolamentoFase2(prisma, semeadas);
    await verificarIsolamentoFase3(prisma, semeadas);
  } finally {
    await prisma.$disconnect();
  }
  await semearCenarios(semeadas, senha);
}

principal().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
});
