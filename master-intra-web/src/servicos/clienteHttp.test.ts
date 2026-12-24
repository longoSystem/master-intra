import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clienteHttp, registrarEventosSessao } from '@/servicos/clienteHttp';
import { definirToken, obterToken } from '@/servicos/sessaoToken';

const TOKEN_NOVO = { access_token: 'novo', tipo_token: 'Bearer', expira_em: '2030-01-01T00:00:00.000Z', exige_troca_senha: false, termos_pendentes: false };

/** API simulada: só aceita o token novo; registra cada chamada recebida. */
function simularApi(refresh: () => { status: number; data: unknown }) {
  const chamadas: string[] = [];
  clienteHttp.defaults.adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    await new Promise((r) => setTimeout(r, 0));
    const autorizacao = String(config.headers.get('Authorization') ?? '');
    chamadas.push(`${config.url} ${autorizacao}`.trim());
    const r = config.url === '/auth/refresh' ? refresh() : autorizacao === 'Bearer novo' ? { status: 200, data: config.url } : { status: 401, data: null };
    const resposta: AxiosResponse = { ...r, statusText: '', headers: {}, config };
    if (r.status >= 400) throw new AxiosError('falha', undefined, config, null, resposta);
    return resposta;
  };
  return chamadas;
}

describe('clienteHttp: renovação da sessão', () => {
  const aoRenovar = vi.fn();
  const aoExpirar = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    registrarEventosSessao({ aoRenovar, aoExpirar });
    definirToken('vencido');
  });

  it('chamadas simultâneas com 401 fazem um único refresh e são repetidas com o token novo', async () => {
    const chamadas = simularApi(() => ({ status: 200, data: TOKEN_NOVO }));
    const respostas = await Promise.all(['/a', '/b', '/c'].map((url) => clienteHttp.get<string>(url)));
    expect(respostas.map((r) => r.data)).toEqual(['/a', '/b', '/c']);
    expect(chamadas.filter((c) => c.startsWith('/auth/refresh'))).toHaveLength(1);
    expect(aoRenovar).toHaveBeenCalledTimes(1);
    expect(obterToken()).toBe('novo');
  });

  it('refresh recusado encerra a sessão e devolve o erro original, sem laço', async () => {
    const chamadas = simularApi(() => ({ status: 401, data: null }));
    await expect(clienteHttp.get('/a')).rejects.toMatchObject({ response: { status: 401 }, config: { url: '/a' } });
    expect(chamadas).toHaveLength(2);
    expect(aoExpirar).toHaveBeenCalledTimes(1);
    expect(obterToken()).toBeNull();
  });

  it('login recusado não tenta renovar', async () => {
    const chamadas = simularApi(() => ({ status: 200, data: TOKEN_NOVO }));
    await expect(clienteHttp.post('/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(chamadas).toHaveLength(1);
    expect(aoExpirar).not.toHaveBeenCalled();
  });

  it('desiste após uma repetição quando o token novo também é recusado', async () => {
    const chamadas = simularApi(() => ({ status: 200, data: { ...TOKEN_NOVO, access_token: 'recusado' } }));
    await expect(clienteHttp.get('/a')).rejects.toMatchObject({ response: { status: 401 } });
    expect(chamadas.filter((c) => c.startsWith('/a '))).toHaveLength(2);
  });
});
