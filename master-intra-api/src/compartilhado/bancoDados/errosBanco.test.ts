import { describe, expect, it } from 'vitest';
import { ErroConflito } from '../erros/index.js';
import { traduzirErroBanco } from './errosBanco.js';

describe('traduzirErroBanco', () => {
  it('RN-RES-01/CA-03: violação da constraint de exclusão vira conflito com mensagem amigável', () => {
    const doPostgres = new Error('conflicting key value violates exclusion constraint "ex_reserva_slots_recurso_id_periodo" (SQLSTATE 23P01)');
    const traduzido = traduzirErroBanco(doPostgres);
    expect(traduzido).toBeInstanceOf(ErroConflito);
    expect(traduzido).toMatchObject({ message: expect.stringContaining('acabou de ser reservado') });
    expect((traduzido as Error).message).not.toContain('ex_reserva_slots');
  });

  it('impasse entre transações vira conflito', () => {
    expect(traduzirErroBanco(new Error('ERROR: deadlock detected'))).toBeInstanceOf(ErroConflito);
  });

  it('não engole erros desconhecidos', () => {
    expect(traduzirErroBanco(new Error('conexão recusada'))).not.toBeInstanceOf(ErroConflito);
  });
});
