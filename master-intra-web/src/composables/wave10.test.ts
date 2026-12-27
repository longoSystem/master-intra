import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { PrioridadeTarefa, SituacaoAssinatura, SituacaoTarefa, TipoAutomacaoPublicacao, type QuadroTarefasDto, type TarefaDto } from '@master-intra/contratos';
import { calcularNovaPosicaoColuna, colunaAdjacenteKanban, formatarMinutosDuracao, validarPrazoRecorrencia } from '@/composables/useTarefas';
import { podeAssinarDocumento, validarCodigoVerificacao } from '@/composables/useDocumentos';
import { converterHoraParaMinutosDia, formatarMinutosParaHora, validarVariaveisModelo } from '@/composables/useCampanhas';
import { formatarHoraAtualizacao, grupoSuprimidoPorPrivacidade } from '@/composables/useIndicadores';
import { useSegredoUnico, validarUrlWebhookHttps } from '@/composables/useIntegracoes';
import QuadroKanban from '@/visoes/tarefas/QuadroKanban.vue';

function criarTarefaExemplo(id: number, situacao: SituacaoTarefa): TarefaDto {
  return {
    id,
    titulo: `Tarefa ${id}`,
    area: null,
    criador: { id: 1, nome: 'Ana' },
    responsavel: { id: 2, nome: 'Bruno' },
    prioridade: PrioridadeTarefa.MEDIA,
    situacao,
    vencida: false,
    estimativa_minutos: 60,
    minutos_executados: 0,
    entrega_em: null,
    etiquetas: [],
    recorrente: false,
    ordem: 0,
    concluida_em: null,
    criado_em: '2026-12-01T10:00:00.000Z',
  };
}

describe('useTarefas e QuadroKanban (RF-TAR-10/11)', () => {
  it('calcula coluna adjacente, reordenação e duração', () => {
    expect(colunaAdjacenteKanban(SituacaoTarefa.A_FAZER, 1)).toBe(SituacaoTarefa.EM_ANDAMENTO);
    expect(colunaAdjacenteKanban(SituacaoTarefa.A_FAZER, -1)).toBeNull();
    expect(formatarMinutosDuracao(90)).toBe('1h 30min');
    expect(validarPrazoRecorrencia(true, '')).toBe(false);
    expect(validarPrazoRecorrencia(true, '2026-12-31')).toBe(true);

    const lista = [criarTarefaExemplo(1, SituacaoTarefa.A_FAZER), criarTarefaExemplo(2, SituacaoTarefa.A_FAZER)];
    expect(calcularNovaPosicaoColuna(lista, 1, 1)).toBe(1);
    expect(calcularNovaPosicaoColuna(lista, 1, -1)).toBeNull();
  });

  it('permite mover cartão no Kanban sem mouse via controles acessíveis', async () => {
    const quadro: QuadroTarefasDto = [
      { situacao: SituacaoTarefa.A_FAZER, tarefas: [criarTarefaExemplo(10, SituacaoTarefa.A_FAZER)] },
      { situacao: SituacaoTarefa.EM_ANDAMENTO, tarefas: [] },
      { situacao: SituacaoTarefa.CONCLUIDA, tarefas: [] },
      { situacao: SituacaoTarefa.ARQUIVADA, tarefas: [] },
    ];
    const wrapper = mount(QuadroKanban, { props: { quadro } });
    const select = wrapper.find('select');
    await select.setValue(SituacaoTarefa.EM_ANDAMENTO);
    expect(wrapper.emitted('mover')?.[0]).toEqual([10, SituacaoTarefa.EM_ANDAMENTO, 0]);
  });
});

describe('useDocumentos (RN-DOC-02)', () => {
  it('só libera assinatura após abertura do documento e aceite marcado', () => {
    expect(podeAssinarDocumento({ aberto: false, situacao: SituacaoAssinatura.NAO_ASSINADO }, true)).toBe(false);
    expect(podeAssinarDocumento({ aberto: true, situacao: SituacaoAssinatura.NAO_ASSINADO }, false)).toBe(false);
    expect(podeAssinarDocumento({ aberto: true, situacao: SituacaoAssinatura.ASSINADO }, true)).toBe(false);
    expect(podeAssinarDocumento({ aberto: true, situacao: SituacaoAssinatura.NAO_ASSINADO }, true)).toBe(true);
    expect(podeAssinarDocumento({ aberto: true, situacao: SituacaoAssinatura.DESATUALIZADO }, true)).toBe(true);
  });

  it('valida código de verificação de 32 caracteres hexadecimais', () => {
    expect(validarCodigoVerificacao('A'.repeat(32))).toBe(true);
    expect(validarCodigoVerificacao('curto')).toBe(false);
  });
});

describe('useCampanhas (RF-CPA-05)', () => {
  it('converte horários e valida variáveis permitidas por tipo', () => {
    expect(formatarMinutosParaHora(545)).toBe('09:05');
    expect(converterHoraParaMinutosDia('14:30')).toBe(870);
    expect(validarVariaveisModelo(TipoAutomacaoPublicacao.BOAS_VINDAS, 'Olá {{nome}}', '<p>{{cargo}}</p>')).toEqual([]);
    expect(validarVariaveisModelo(TipoAutomacaoPublicacao.BOAS_VINDAS, 'Olá {{anos}}', '<p>{{nome}}</p>')).toEqual(['anos']);
  });
});

describe('useIndicadores (RN-IND-01 / RN-IND-03)', () => {
  it('suprime grupos com menos de 5 pessoas e formata HH:mm', () => {
    expect(grupoSuprimidoPorPrivacidade({ suprimido: true, tamanho_grupo: 10 })).toBe(true);
    expect(grupoSuprimidoPorPrivacidade({ suprimido: false, tamanho_grupo: 4 })).toBe(true);
    expect(grupoSuprimidoPorPrivacidade({ suprimido: false, tamanho_grupo: 5 })).toBe(false);
    expect(formatarHoraAtualizacao('2026-12-27T15:42:00.000Z', 'UTC')).toBe('15:42');
  });
});

describe('useIntegracoes (RF-API-07)', () => {
  it('exibe segredo uma única vez e limpa ao fechar', () => {
    const { segredoAtual, exibirSegredo, limparSegredo } = useSegredoUnico();
    exibirSegredo({ titulo: 'ERP', identificador: 'cid', segredo: 'segredo-unico' });
    expect(segredoAtual.value?.segredo).toBe('segredo-unico');
    limparSegredo();
    expect(segredoAtual.value).toBeNull();
    expect(validarUrlWebhookHttps('https://exemplo.com/hook')).toBe(true);
    expect(validarUrlWebhookHttps('http://exemplo.com/hook')).toBe(false);
  });
});
