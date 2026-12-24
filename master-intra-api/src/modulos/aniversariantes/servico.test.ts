import { FiltroAniversariantes, listarAniversariantesQuerySchema, PerfilAcessoCodigo, type Id } from '@master-intra/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbienteTeste, type AmbienteTeste } from '../../__testes__/memoria.js';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ServicoAniversariantes } from './servico.js';

describe('ServicoAniversariantes — janelas de data, 29/02 e RN-ANI', () => {
  let amb: AmbienteTeste;
  let servico: ServicoAniversariantes;
  let empresa: Id;
  let leitor: Id;

  const ator = (usuarioId: Id): UsuarioAutenticado => ({
    usuarioId,
    empresaId: empresa,
    sessaoId: 1,
    exigeTrocaSenha: false,
    ...amb.banco.autorizacao(empresa, usuarioId),
  });
  const pessoa = (email: string, nascimento: string | null, admissao: string | null = null): Id =>
    amb.banco.criarUsuario(empresa, email, [PerfilAcessoCodigo.COLABORADOR], { nascimento, admissao });
  const ids = async (filtro: FiltroAniversariantes, mes?: number): Promise<Id[]> =>
    (await servico.listar(ator(leitor), listarAniversariantesQuerySchema.parse({ filtro, mes }))).map((a) => a.usuario.id);

  beforeEach(() => {
    amb = criarAmbienteTeste();
    servico = amb.servicos.wave06.aniversariantes;
    empresa = amb.banco.criarEmpresa('alfa');
    leitor = pessoa('leitor@alfa.test', null);
  });

  it('aplica as janelas HOJE, SEMANA (dom–sáb), ÚLTIMOS 7, PRÓXIMOS 15 (virando o ano) e POR_MES', async () => {
    // Hoje = quarta 23/12/2026; semana = 20/12 a 26/12.
    const hoje = pessoa('hoje@alfa.test', '1985-12-23');
    const domingo = pessoa('domingo@alfa.test', '1991-12-20');
    const ontem = pessoa('ontem@alfa.test', '1992-12-22');
    const janeiro = pessoa('janeiro@alfa.test', '1993-01-05');
    const longe = pessoa('longe@alfa.test', '1994-03-10');

    expect(await ids(FiltroAniversariantes.HOJE)).toEqual([hoje]);
    expect(await ids(FiltroAniversariantes.SEMANA)).toEqual([domingo, ontem, hoje]);
    expect(await ids(FiltroAniversariantes.ULTIMOS_7_DIAS)).toEqual([domingo, ontem]);
    expect(await ids(FiltroAniversariantes.PROXIMOS_15_DIAS)).toEqual([hoje, janeiro]);
    expect(await ids(FiltroAniversariantes.POR_MES, 3)).toEqual([longe]);
  });

  it('29/02 entra na janela de fevereiro em ano não bissexto (ocorrência em 28/02) e o DTO nunca carrega o ano', async () => {
    const bissexto = pessoa('bissexto@alfa.test', '1996-02-29');
    const lista = await servico.listar(ator(leitor), listarAniversariantesQuerySchema.parse({ filtro: FiltroAniversariantes.POR_MES, mes: 2 }));
    expect(lista.map((a) => a.usuario.id)).toEqual([bissexto]);
    expect(lista[0]).toMatchObject({ dia: 29, mes: 2 });
    expect(JSON.stringify(lista)).not.toContain('1996');
  });

  it('mensagem só até 7 dias após a data e tempo de casa exige ao menos 1 ano', async () => {
    const antiga = pessoa('antiga@alfa.test', '1990-12-10');
    const novata = pessoa('novata@alfa.test', null, '2026-12-23');
    await expect(servico.enviarMensagem(ator(leitor), antiga, { tipo: 'ANIVERSARIO', texto: 'Atrasado!' }, { idRequisicao: 'r1', ipHash: null })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
    await expect(servico.enviarMensagem(ator(leitor), novata, { tipo: 'TEMPO_CASA', texto: 'Parabéns!' }, { idRequisicao: 'r2', ipHash: null })).rejects.toBeInstanceOf(
      ErroValidacao,
    );
  });
});
