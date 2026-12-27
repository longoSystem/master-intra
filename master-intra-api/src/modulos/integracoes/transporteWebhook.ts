import { lookup as resolverDns, type LookupAddress } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import type { TransporteWebhook } from './ports.js';

const TEMPO_LIMITE_MS = 10_000;

const bloqueadosV4 = new BlockList();
for (const [rede, prefixo] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  bloqueadosV4.addSubnet(rede, prefixo, 'ipv4');
}

/** Em IPv6 só o espaço global é aceito, menos documentação e túneis que embutem um IPv4 (Teredo, 6to4). */
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const excecoesV6 = new BlockList();
excecoesV6.addSubnet('2001::', 23, 'ipv6');
excecoesV6.addSubnet('2001:db8::', 32, 'ipv6');
excecoesV6.addSubnet('2002::', 16, 'ipv6');

/** Endereço público roteável: fora de redes privadas, loopback, link-local, metadados de nuvem e reservadas. */
export function ipPublico(ip: string): boolean {
  const versao = isIP(ip);
  if (versao === 4) return !bloqueadosV4.check(ip, 'ipv4');
  return versao === 6 && globalV6.check(ip, 'ipv6') && !excecoesV6.check(ip, 'ipv6');
}

const DESTINO_RECUSADO = 'Destino recusado: endereço interno ou reservado.';

/**
 * O IP é conferido no `lookup` da própria conexão: o endereço validado é o mesmo que será usado
 * (sem janela para DNS rebinding). Redirecionamentos não são seguidos.
 */
export const lookupPublico: LookupFunction = (host, opcoes, callback) => {
  resolverDns(host, { ...opcoes, all: true }, (erro, enderecos: LookupAddress[]) => {
    if (erro) return callback(erro, '', 0);
    const [primeiro] = enderecos;
    if (!primeiro || enderecos.some((e) => !ipPublico(e.address))) return callback(new Error(DESTINO_RECUSADO), '', 0);
    if (opcoes.all) return callback(null, enderecos);
    return callback(null, primeiro.address, primeiro.family);
  });
};

/** Hosts liberados por configuração (`WEBHOOK_HOSTS_INTERNOS`) dispensam a verificação de IP. */
export class TransporteWebhookHttps implements TransporteWebhook {
  private readonly internos: ReadonlySet<string>;

  constructor(hostsInternos: readonly string[]) {
    this.internos = new Set(hostsInternos);
  }

  destinoPermitido(bruta: string): boolean {
    if (!URL.canParse(bruta)) return false;
    const url = new URL(bruta);
    if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (this.internos.has(host)) return true;
    if (isIP(host) !== 0) return ipPublico(host);
    return host.includes('.') && !/(^|\.)(localhost|local|internal)\.?$/.test(host);
  }

  enviar({ url, corpo, cabecalhos }: { url: string; corpo: string; cabecalhos: Readonly<Record<string, string>> }): Promise<{ statusHttp: number } | { erro: string }> {
    if (!this.destinoPermitido(url)) return Promise.resolve({ erro: DESTINO_RECUSADO });
    const interno = this.internos.has(new URL(url).hostname.toLowerCase());
    return new Promise((resolver) => {
      const pedido = request(
        url,
        {
          method: 'POST',
          headers: { ...cabecalhos, 'Content-Length': Buffer.byteLength(corpo) },
          signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
          ...(interno ? {} : { lookup: lookupPublico }),
        },
        (resposta) => {
          resolver({ statusHttp: resposta.statusCode ?? 0 });
          // O corpo da resposta não interessa; encerra sem baixar.
          resposta.destroy();
        },
      );
      pedido.on('error', (erro) => resolver({ erro: erro.name === 'AbortError' || erro.name === 'TimeoutError' ? 'O destino não respondeu a tempo.' : erro.message }));
      pedido.end(corpo);
    });
  }
}
