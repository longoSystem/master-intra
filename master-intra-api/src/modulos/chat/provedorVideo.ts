import { randomUUID } from 'node:crypto';
import type { Id } from '@master-intra/contratos';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ProvedorVideoconferencia } from './ports.js';

export interface OpcoesProvedorLinkConfiguravel {
  baseUrl?: string;
  hostsPermitidos?: readonly string[];
  provedorPadrao?: string;
}

/**
 * Adaptador padrão "link configurável" (RN-CHT-03): valida URL https:// (e host permitido,
 * se configurado) ou gera um link de sala no host base configurado sem armazenar mídia própria.
 */
export class ProvedorLinkConfiguravel implements ProvedorVideoconferencia {
  readonly nomePadrao: string;
  private readonly baseUrl: string;
  private readonly hostsPermitidos: ReadonlySet<string>;

  constructor(opcoes: OpcoesProvedorLinkConfiguravel = {}) {
    this.nomePadrao = opcoes.provedorPadrao ?? 'LINK_CONFIGURAVEL';
    this.baseUrl = (opcoes.baseUrl ?? 'https://reunioes.masterintra.local/sala').replace(/\/+$/, '');
    this.hostsPermitidos = new Set((opcoes.hostsPermitidos ?? []).map((h) => h.toLowerCase()));
  }

  async prepararSala(entrada: {
    empresaId: Id;
    titulo: string;
    provedor: string;
    urlInformada?: string | undefined;
  }): Promise<{ provedor: string; urlExterna: string }> {
    const provedor = entrada.provedor.trim() || this.nomePadrao;

    if (entrada.urlInformada) {
      const parsed = validarUrlReuniao(entrada.urlInformada, this.hostsPermitidos);
      return { provedor, urlExterna: parsed.toString() };
    }

    const urlGerada = `${this.baseUrl}/${entrada.empresaId}-${randomUUID()}`;
    const parsed = validarUrlReuniao(urlGerada, new Set());
    return { provedor, urlExterna: parsed.toString() };
  }
}

function validarUrlReuniao(urlTexto: string, hostsPermitidos: ReadonlySet<string>): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlTexto);
  } catch {
    throw new ErroValidacao(undefined, { url_externa: ['URL de reunião inválida'] });
  }
  if (parsed.protocol !== 'https:') {
    throw new ErroValidacao(undefined, { url_externa: ['URL da reunião deve usar protocolo https://'] });
  }
  if (hostsPermitidos.size > 0 && !hostsPermitidos.has(parsed.hostname.toLowerCase())) {
    throw new ErroValidacao(undefined, { url_externa: ['Host da reunião não está na lista de provedores permitidos'] });
  }
  return parsed;
}
