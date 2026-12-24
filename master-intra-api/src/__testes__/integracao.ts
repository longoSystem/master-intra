import { randomBytes } from 'node:crypto';
import { argon2id, hash } from 'argon2';
import type { PrismaClient } from '@prisma/client';
import type { Id, PerfilAcessoCodigo } from '@master-intra/contratos';
import { config } from 'dotenv';
import type { FastifyInstance } from 'fastify';
import { construirAplicacao } from '../aplicacao.js';
import { criarClientePrisma } from '../compartilhado/bancoDados/clientePrisma.js';
import { UnidadeTrabalhoPrisma, definirContextoRls } from '../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { comporServicosPrisma, type ServicosAplicacao } from '../composicao.js';
import { caminhoEnvRaiz, validarAmbiente } from '../config/ambiente.js';
import { ProvisionarEmpresa } from '../modulos/admin/provisionamento/provisionarEmpresa.js';
import { RepositorioProvisionamentoEmpresaPrisma } from '../modulos/admin/provisionamento/repositorioProvisionamentoPrisma.js';

/**
 * Apoio aos testes de integração com PostgreSQL. O banco vem SOMENTE de DATABASE_URL_TEST
 * (papel de runtime `master_intra_app`), já com migrations e `npm run seed` aplicados.
 * Cada execução provisiona empresas novas e nada é apagado: use um banco descartável.
 */
const BANCO_DESENVOLVIMENTO = 'master-intra-saas';

function lerUrlTeste(): string {
  const doArquivo = config({ path: caminhoEnvRaiz, quiet: true, processEnv: {} }).parsed;
  return (process.env.DATABASE_URL_TEST ?? doArquivo?.DATABASE_URL_TEST ?? '').trim();
}

const urlTeste = lerUrlTeste();
export const semBancoDeTeste = urlTeste === '';

export function avisarSemBanco(): void {
  if (semBancoDeTeste) console.warn('[integração] IGNORADOS: defina DATABASE_URL_TEST (ver README, "Testes de integração") para executá-los.');
}

export interface UsuarioIntegracao {
  id: Id;
  email: string;
  nome: string;
}

export interface EmpresaIntegracao {
  id: Id;
  slug: string;
  matrizId: Id;
}

export type Cabecalhos = { authorization: string };

export interface BancoIntegracao {
  prisma: PrismaClient;
  uow: UnidadeTrabalhoPrisma;
  app: FastifyInstance;
  servicos: ServicosAplicacao;
  criarEmpresa(rotulo: string, limiteUnidades?: number): Promise<EmpresaIntegracao>;
  criarDepartamento(empresa: EmpresaIntegracao, nome: string): Promise<Id>;
  criarUsuario(empresa: EmpresaIntegracao, chave: string, perfis: readonly PerfilAcessoCodigo[], departamentoId?: Id): Promise<UsuarioIntegracao>;
  login(empresa: EmpresaIntegracao, usuario: UsuarioIntegracao): Promise<Cabecalhos>;
  encerrar(): Promise<void>;
}

/** Recusa o banco de desenvolvimento e papéis que ignoram RLS (os testes passariam sem provar nada). */
async function validarBanco(prisma: PrismaClient): Promise<void> {
  const [papel] = await prisma.$queryRaw<{ banco: string; ignora_rls: boolean }[]>`
    SELECT current_database()::text AS banco, (rolsuper OR rolbypassrls) AS ignora_rls FROM pg_roles WHERE rolname = current_user`;
  if (!papel || papel.banco === BANCO_DESENVOLVIMENTO) throw new Error('DATABASE_URL_TEST aponta para o banco de desenvolvimento: use um banco separado.');
  if (papel.ignora_rls) throw new Error('DATABASE_URL_TEST deve usar o papel de runtime (master_intra_app), sem superusuário nem BYPASSRLS.');
  if ((await prisma.perfilPadrao.count()) === 0) throw new Error('Banco de teste sem catálogos: execute as migrations e `npm run seed` nele.');
}

export async function abrirBancoIntegracao(): Promise<BancoIntegracao> {
  const prisma = criarClientePrisma(urlTeste);
  await validarBanco(prisma);
  const segredo = (): string => randomBytes(32).toString('hex');
  const ambiente = validarAmbiente({
    NODE_ENV: 'test',
    DATABASE_URL: urlTeste,
    JWT_ACCESS_SECRET: segredo(),
    JWT_REFRESH_SECRET: segredo(),
    FIELD_ENCRYPTION_KEY: segredo(),
    HASH_PEPPER: segredo(),
    CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    WORKER_ENABLED: 'false',
  });
  const servicos = comporServicosPrisma(ambiente, { info: () => undefined, error: () => undefined });
  const app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos });
  await app.ready();

  const uow = new UnidadeTrabalhoPrisma(prisma);
  const senha = randomBytes(12).toString('hex');
  const senhaHash = await hash(senha, { type: argon2id });
  const execucao = randomBytes(4).toString('hex');
  let clientes = 0;

  return {
    prisma,
    uow,
    app,
    servicos,
    async criarEmpresa(rotulo, limiteUnidades = 1) {
      const slug = `int-${rotulo}-${execucao}`;
      const criada = await new ProvisionarEmpresa(new RepositorioProvisionamentoEmpresaPrisma(prisma)).executar({
        nome: `Empresa ${rotulo} (integração)`,
        slug,
        limite_unidades: limiteUnidades,
      });
      return { id: criada.empresaId, slug, matrizId: criada.matrizId };
    },
    criarDepartamento: (empresa, nome) =>
      uow.executarNoContextoEmpresa(empresa.id, async (tx) => (await tx.departamento.create({ data: { empresa_id: empresa.id, nome } })).id),
    criarUsuario: (empresa, chave, perfis, departamentoId) =>
      uow.executarNoContextoEmpresa(empresa.id, async (tx) => {
        const email = `${chave}@${empresa.slug}.teste.invalid`;
        const nome = `Pessoa ${chave}`;
        const { id } = await tx.usuario.create({
          data: { empresa_id: empresa.id, nome, email, situacao: 'ATIVO', unidade_id: empresa.matrizId, departamento_id: departamentoId ?? null },
          select: { id: true },
        });
        await tx.usuarioUnidade.create({ data: { empresa_id: empresa.id, usuario_id: id, unidade_id: empresa.matrizId } });
        for (const { id: perfilId } of await tx.perfilAcesso.findMany({ where: { codigo: { in: [...perfis] } }, select: { id: true } })) {
          await tx.usuarioPerfil.create({ data: { empresa_id: empresa.id, usuario_id: id, perfil_id: perfilId } });
        }
        await definirContextoRls(tx, empresa.id, { usuarioId: id });
        await tx.credencialUsuario.create({ data: { empresa_id: empresa.id, usuario_id: id, senha_hash: senhaHash, exige_troca_senha: false } });
        return { id, email, nome };
      }),
    async login(empresa, usuario) {
      clientes += 1; // IP próprio: o limite de 10 logins/min é por endereço
      const r = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        remoteAddress: `10.9.0.${clientes}`,
        payload: { empresa: empresa.slug, email: usuario.email, senha },
      });
      if (r.statusCode !== 200) throw new Error(`Login de teste falhou (${r.statusCode})`);
      return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
    },
    async encerrar() {
      await app.close();
      await prisma.$disconnect();
    },
  };
}
