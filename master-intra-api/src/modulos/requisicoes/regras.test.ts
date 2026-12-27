import { AcaoTramite, TipoCampoFormulario, TipoResponsavelEtapa, type CampoFormularioDto, type EtapaFluxoDto } from '@master-intra/contratos';
import { describe, expect, it } from 'vitest';
import { ErroDominio } from '../../compartilhado/erros/index.js';
import { criarCalendario, somarHorasUteis, somarTempoUtil, tempoUtilEntre } from './calendario.js';
import { avaliarCondicao, proximaEtapa, validarRespostas } from './formulario.js';
import type { TramiteRegistro } from './ports.js';
import { produtividade } from './regras.js';

const SP = 'America/Sao_Paulo';
const QUARTA_9H = new Date('2026-12-23T12:00:00Z');

describe('Calendário de horas úteis (RN-REQ-05)', () => {
  const semFeriado = criarCalendario(SP, [], QUARTA_9H);

  it('pula almoço, noite, fim de semana e feriados', () => {
    expect(somarHorasUteis(QUARTA_9H, 4, semFeriado).toISOString()).toBe('2026-12-23T17:00:00.000Z');
    expect(somarHorasUteis(QUARTA_9H, 9, semFeriado).toISOString()).toBe('2026-12-24T13:00:00.000Z');
    const natal = criarCalendario(SP, [{ data: '2020-12-25', recorrente_anual: true }], QUARTA_9H);
    // 17h úteis: quarta, quinta e 1h da segunda (sexta é feriado).
    expect(somarHorasUteis(QUARTA_9H, 17, natal).toISOString()).toBe('2026-12-28T13:00:00.000Z');
    expect(somarHorasUteis(QUARTA_9H, 17, semFeriado).toISOString()).toBe('2026-12-25T13:00:00.000Z');
  });

  it('mede o expediente entre dois instantes e é inverso da soma', () => {
    const fim = somarTempoUtil(QUARTA_9H, 13 * 3_600_000, semFeriado);
    expect(tempoUtilEntre(QUARTA_9H, fim, semFeriado)).toBe(13 * 3_600_000);
    expect(tempoUtilEntre(fim, QUARTA_9H, semFeriado)).toBe(0);
  });

  it('usa o fuso da unidade', () => {
    const manaus = criarCalendario('America/Manaus', [], QUARTA_9H);
    // 8h em Manaus: o expediente começa uma hora depois.
    expect(somarHorasUteis(QUARTA_9H, 1, manaus).toISOString()).toBe('2026-12-23T14:00:00.000Z');
  });
});

describe('Formulário dinâmico e desvios (RF-REQ-16/19)', () => {
  const campo = (chave: string, tipo: TipoCampoFormulario, extra: Partial<CampoFormularioDto> = {}): CampoFormularioDto => ({
    id: 1, chave, rotulo: chave, tipo, obrigatorio: true, ordem: 1, ajuda: null, opcoes: [], condicao_exibicao: null, ...extra,
  });
  const campos = [
    campo('tipo', TipoCampoFormulario.LISTA, { opcoes: [{ valor: 'compra', rotulo: 'Compra' }, { valor: 'viagem', rotulo: 'Viagem' }] }),
    campo('valor', TipoCampoFormulario.MOEDA, { condicao_exibicao: { campo: 'tipo', operador: 'IGUAL', valor: 'compra' } }),
  ];

  it('avalia os operadores e trata resposta ausente como falsa', () => {
    expect(avaliarCondicao({ campo: 'v', operador: 'MAIOR', valor: 10 }, { v: 11 })).toBe(true);
    expect(avaliarCondicao({ campo: 'v', operador: 'MAIOR', valor: 10 }, { v: 10 })).toBe(false);
    expect(avaliarCondicao({ campo: 'v', operador: 'MENOR_IGUAL', valor: 10 }, { v: 10 })).toBe(true);
    expect(avaliarCondicao({ campo: 'v', operador: 'MAIOR', valor: 10 }, {})).toBe(false);
  });

  it('exige só os campos visíveis e descarta a resposta de campo oculto', () => {
    expect(() => validarRespostas(campos, { tipo: 'compra' }, false)).toThrow(ErroDominio);
    expect(() => validarRespostas(campos, { tipo: 'inexistente' }, false)).toThrow(ErroDominio);
    expect(validarRespostas(campos, { tipo: 'viagem', valor: 5 }, false).respostas).toEqual({ tipo: 'viagem' });
    expect(validarRespostas(campos, {}, true).respostas).toEqual({});
  });

  it('segue o primeiro desvio atendido, a ordem ou conclui', () => {
    const etapa = (chave: string, ordem: number, regras: EtapaFluxoDto['regras_desvio'] = []): EtapaFluxoDto => ({
      id: ordem, chave, nome: chave, descricao: null, ordem, tipo_responsavel: TipoResponsavelEtapa.SUPERIOR, responsavel: null, prazo_horas_uteis: null, regras_desvio: regras,
    });
    const [a, b, d] = [
      etapa('a', 1, [
        { condicoes: [{ campo: 'valor', operador: 'MAIOR', valor: 1000 }], etapa_destino: 'c' },
        { condicoes: [{ campo: 'valor', operador: 'MENOR', valor: 10 }], etapa_destino: null },
      ]),
      etapa('b', 2),
      etapa('c', 3),
    ] as const;
    const etapas = [a, b, d];
    expect(proximaEtapa(etapas, a, { valor: 5000 })?.chave).toBe('c');
    expect(proximaEtapa(etapas, a, { valor: 5 })).toBeNull();
    expect(proximaEtapa(etapas, a, { valor: 100 })?.chave).toBe('b');
    expect(proximaEtapa(etapas, d, {})).toBeNull();
  });
});

describe('Produtividade (RF-REQ-10)', () => {
  it('conta decisões por pessoa e mede o tempo desde o recebimento', () => {
    const t = (id: number, acao: AcaoTramite, ator: number, hora: number): TramiteRegistro => ({
      id, requisicaoId: 1, etapa: null, acao, ator: { id: ator, nome: `P${ator}` }, delegadoDe: null, encaminhadoPara: null, justificativa: null, justificativaCifrada: null,
      criadoEm: new Date(QUARTA_9H.getTime() + hora * 3_600_000),
    });
    const r = produtividade([t(1, AcaoTramite.ENVIAR, 1, 0), t(2, AcaoTramite.APROVAR, 2, 2), t(3, AcaoTramite.REPROVAR, 3, 6)]);
    expect(r.find((p) => p.responsavel.id === 2)).toMatchObject({ aprovadas: 1, media_horas_decisao: 2 });
    expect(r.find((p) => p.responsavel.id === 3)).toMatchObject({ reprovadas: 1, media_horas_decisao: 4 });
  });
});
