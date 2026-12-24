import type { PrismaClient } from '@prisma/client';
import type { Id } from '@master-intra/contratos';
import type { ResolvedorEmpresa } from '../ports.js';

/** `empresa_identificadores` possui política de SELECT pública (apenas ativos). */
export class ResolvedorEmpresaPrisma implements ResolvedorEmpresa {
  constructor(private readonly prisma: PrismaClient) {}

  async resolverSlug(slug: string): Promise<Id | null> {
    const identificador = await this.prisma.empresaIdentificador.findFirst({
      where: { slug, ativo: true },
      select: { empresa_id: true },
    });
    return identificador?.empresa_id ?? null;
  }
}
