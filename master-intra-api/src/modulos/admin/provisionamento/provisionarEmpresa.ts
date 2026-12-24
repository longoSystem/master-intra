import { z } from 'zod';
import type { Id } from '@master-intra/contratos';
import { ErroConflito, ErroValidacao } from '../../../compartilhado/erros/index.js';

/** Dados validados para criar uma empresa (tenant) com sua matriz e catálogos. */
export interface DadosProvisionamentoEmpresa {
  nome: string;
  slug: string;
  limiteUnidades: number;
  nomeMatriz: string;
}

export interface EmpresaProvisionada {
  empresaId: Id;
  matrizId: Id;
  slug: string;
}

/** Port de persistência do provisionamento (DIP). */
export interface RepositorioProvisionamentoEmpresa {
  slugEmUso(slug: string): Promise<boolean>;
  provisionar(dados: DadosProvisionamentoEmpresa): Promise<EmpresaProvisionada>;
}

export const provisionarEmpresaSchema = z
  .object({
    nome: z.string().trim().min(2).max(150),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/),
    limite_unidades: z.number().int().positive().max(1000),
    nome_matriz: z.string().trim().min(2).max(150).default('Matriz'),
  })
  .strict();

export type EntradaProvisionarEmpresa = z.input<typeof provisionarEmpresaSchema>;

/**
 * Caso de uso: provisiona uma empresa (empresa, identificador, matriz, perfis,
 * módulos, finalidades, termos v1, bases legais e configuração visual) em uma
 * única transação. Rejeita slug já utilizado.
 */
export class ProvisionarEmpresa {
  constructor(private readonly repositorio: RepositorioProvisionamentoEmpresa) {}

  async executar(entrada: EntradaProvisionarEmpresa): Promise<EmpresaProvisionada> {
    const resultado = provisionarEmpresaSchema.safeParse(entrada);
    if (!resultado.success) {
      throw new ErroValidacao('Dados de provisionamento inválidos.');
    }
    const dados = resultado.data;

    if (await this.repositorio.slugEmUso(dados.slug)) {
      throw new ErroConflito(`O identificador "${dados.slug}" já está em uso.`);
    }

    return this.repositorio.provisionar({
      nome: dados.nome,
      slug: dados.slug,
      limiteUnidades: dados.limite_unidades,
      nomeMatriz: dados.nome_matriz,
    });
  }
}
