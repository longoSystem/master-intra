import { slugEmpresaSchema } from '@master-intra/contratos';

/** Chave do dispositivo: guarda só o código da empresa, nenhum dado pessoal (LAC-03). */
export const CHAVE_CODIGO_EMPRESA = 'mi_codigo_empresa';

const SUBDOMINIOS_IGNORADOS = new Set(['www', 'app', 'localhost']);

/** Extrai o código da empresa do subdomínio (`acme.dominio.com.br` → `acme`). */
export function empresaDoSubdominio(hostname: string): string | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname === 'localhost') return null;
  const partes = hostname.split('.');
  if (partes.length < 3) return null;
  const candidato = partes[0] ?? '';
  if (SUBDOMINIOS_IGNORADOS.has(candidato)) return null;
  const valido = slugEmpresaSchema.safeParse(candidato);
  return valido.success ? valido.data : null;
}

export function lerCodigoLembrado(armazenamento: Pick<Storage, 'getItem'> = localStorage): string | null {
  const valor = armazenamento.getItem(CHAVE_CODIGO_EMPRESA);
  if (!valor) return null;
  const valido = slugEmpresaSchema.safeParse(valor);
  return valido.success ? valido.data : null;
}

export function lembrarCodigo(codigo: string, armazenamento: Pick<Storage, 'setItem'> = localStorage): void {
  armazenamento.setItem(CHAVE_CODIGO_EMPRESA, codigo);
}

export function esquecerCodigo(armazenamento: Pick<Storage, 'removeItem'> = localStorage): void {
  armazenamento.removeItem(CHAVE_CODIGO_EMPRESA);
}
