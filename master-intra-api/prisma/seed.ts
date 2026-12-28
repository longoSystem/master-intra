import { config } from 'dotenv';
import { caminhoEnvRaiz } from '../src/config/ambiente.js';
import { criarClientePrisma } from '../src/compartilhado/bancoDados/clientePrisma.js';
import { ProvisionarEmpresa } from '../src/modulos/admin/provisionamento/provisionarEmpresa.js';
import { RepositorioProvisionamentoEmpresaPrisma } from '../src/modulos/admin/provisionamento/repositorioProvisionamentoPrisma.js';
import { atualizarEmpresasFase2 } from './atualizarEmpresasFase2.js';
import { atualizarEmpresasFase3 } from './atualizarEmpresasFase3.js';
import { semearCatalogos } from './semearCatalogos.js';

/**
 * Seed base (idempotente). Sem usuários reais.
 * Uso: `npm run seed` — opcionalmente provisiona uma empresa:
 *   npm run seed -- --empresa-slug=minha-empresa --empresa-nome="Minha Empresa" --limite-unidades=5
 */
config({ path: caminhoEnvRaiz, quiet: true });

function argumento(nome: string): string | undefined {
  const prefixo = `--${nome}=`;
  return process.argv.find((a) => a.startsWith(prefixo))?.slice(prefixo.length);
}

async function principal(): Promise<void> {
  const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Defina DATABASE_MIGRATION_URL (ou DATABASE_URL) no .env da raiz.');
  const prisma = criarClientePrisma(url);
  try {
    const resumo = await semearCatalogos(prisma);
    console.log('Catálogos globais semeados:', resumo);
    console.log('Fase 2 habilitada em empresas existentes:', await atualizarEmpresasFase2(prisma));
    console.log('Fase 3 habilitada em empresas existentes:', await atualizarEmpresasFase3(prisma));

    const slug = argumento('empresa-slug');
    if (slug === undefined) return;

    const repositorio = new RepositorioProvisionamentoEmpresaPrisma(prisma);
    if (await repositorio.slugEmUso(slug)) {
      console.log(`Empresa "${slug}" já provisionada; nada a fazer.`);
      return;
    }
    const empresa = await new ProvisionarEmpresa(repositorio).executar({
      nome: argumento('empresa-nome') ?? slug,
      slug,
      limite_unidades: Number(argumento('limite-unidades') ?? '1'),
    });
    console.log('Empresa provisionada:', empresa);
  } finally {
    await prisma.$disconnect();
  }
}

principal().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
});
