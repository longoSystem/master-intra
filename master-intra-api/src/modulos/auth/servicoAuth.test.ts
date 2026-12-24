import { ChaveParametro, EtapaLogin, PerfilAcessoCodigo, SituacaoUsuario, TipoTermo, type Id } from '@master-intra/contratos';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CLIENTE_TESTE,
  CODIGO_TOTP_VALIDO,
  SENHA_VALIDA,
  criarAmbienteTeste,
  type AmbienteTeste,
} from '../../__testes__/memoria.js';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoAutenticado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { MENSAGEM_LOGIN_INVALIDO, type ResultadoSessao, type ServicoAuth } from './servicoAuth.js';

const NOVA_SENHA = 'Montanha-Verde-Serena-77';

describe('ServicoAuth', () => {
  let amb: AmbienteTeste;
  let auth: ServicoAuth;
  let empresaA: Id;
  let empresaB: Id;
  let ana: Id;

  beforeEach(() => {
    amb = criarAmbienteTeste();
    auth = amb.servicos.auth;
    empresaA = amb.banco.criarEmpresa('alfa');
    empresaB = amb.banco.criarEmpresa('beta');
    ana = amb.banco.criarUsuario(empresaA, 'ana@alfa.test');
    amb.banco.criarUsuario(empresaB, 'bruno@beta.test');
  });

  async function entrar(email = 'ana@alfa.test', empresa = 'alfa', senha = SENHA_VALIDA): Promise<ResultadoSessao> {
    const r = await auth.login({ empresa, email, senha }, CLIENTE_TESTE);
    if (r.etapa !== EtapaLogin.AUTENTICADO) throw new Error('esperava sessão');
    return r;
  }

  async function falhaGenerica(promessa: Promise<unknown>): Promise<void> {
    await expect(promessa).rejects.toBeInstanceOf(ErroNaoAutenticado);
    await expect(promessa).rejects.toThrow(MENSAGEM_LOGIN_INVALIDO);
  }

  describe('login', () => {
    it('autentica e emite access JWT + refresh opaco (cookie)', async () => {
      const r = await entrar();
      expect(r.resposta.tipo_token).toBe('Bearer');
      expect(r.refreshToken).toMatch(/^\d+\./);
      const ator = await auth.autenticar(r.resposta.access_token);
      expect(ator).toMatchObject({ usuarioId: ana, empresaId: empresaA });
      expect(amb.auditoria.acoes()).toContain('LOGIN_SUCESSO');
      // refresh é persistido apenas como hash
      expect(amb.banco.sessoes[0]?.refreshHash).not.toBe(r.refreshToken);
    });

    it('usa a mesma mensagem genérica para senha errada, e-mail inexistente e empresa inexistente', async () => {
      await falhaGenerica(auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: 'errada' }, CLIENTE_TESTE));
      await falhaGenerica(auth.login({ empresa: 'alfa', email: 'ninguem@alfa.test', senha: SENHA_VALIDA }, CLIENTE_TESTE));
      await falhaGenerica(auth.login({ empresa: 'gama', email: 'ana@alfa.test', senha: SENHA_VALIDA }, CLIENTE_TESTE));
    });

    it('falha com e-mail de outra empresa (tenant resolvido pelo slug)', async () => {
      await falhaGenerica(auth.login({ empresa: 'alfa', email: 'bruno@beta.test', senha: SENHA_VALIDA }, CLIENTE_TESTE));
      await expect(entrar('bruno@beta.test', 'beta')).resolves.toBeTruthy();
    });

    it('bloqueia após o máximo de tentativas, notifica e recusa mesmo com a senha correta', async () => {
      for (let i = 0; i < 3; i++) {
        await falhaGenerica(auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: 'errada' }, CLIENTE_TESTE));
      }
      expect(amb.banco.credencial(ana)?.bloqueadoAte).toBeInstanceOf(Date);
      expect(amb.email.enviadas.map((m) => m.assunto)).toContain('Acesso bloqueado temporariamente');
      await falhaGenerica(auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: SENHA_VALIDA }, CLIENTE_TESTE));
      amb.relogio.avancarMinutos(16);
      await expect(entrar()).resolves.toBeTruthy();
    });

    it('recusa usuário inativo com a mensagem genérica', async () => {
      amb.banco.usuario(ana).situacao = SituacaoUsuario.INATIVO;
      await falhaGenerica(auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: SENHA_VALIDA }, CLIENTE_TESTE));
      expect(amb.auditoria.acoes()).toContain('LOGIN_USUARIO_INATIVO');
    });

    it('sinaliza troca obrigatória no primeiro acesso', async () => {
      amb.banco.usuario(ana).situacao = SituacaoUsuario.PRIMEIRO_ACESSO;
      const r = await entrar();
      expect(r.resposta.exige_troca_senha).toBe(true);
    });

    it('ociosidade: 30 min para administradores e 8 h para demais perfis', async () => {
      const comum = await entrar();
      expect(comum.refreshExpiraEm.getTime() - amb.relogio.agora().getTime()).toBe(480 * 60_000);
      amb.banco.criarUsuario(empresaA, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL]);
      const admin = await entrar('admin@alfa.test');
      expect(admin.refreshExpiraEm.getTime() - amb.relogio.agora().getTime()).toBe(30 * 60_000);
    });
  });

  describe('refresh / logout / sessões', () => {
    it('rotaciona o refresh e revoga a família inteira ao detectar reuso', async () => {
      const inicial = await entrar();
      const renovada = await auth.renovar(inicial.refreshToken, CLIENTE_TESTE);
      expect(renovada.refreshToken).not.toBe(inicial.refreshToken);
      await expect(auth.renovar(inicial.refreshToken, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroNaoAutenticado);
      expect(amb.banco.sessoes.every((s) => s.revogadaEm !== null)).toBe(true);
      await expect(auth.renovar(renovada.refreshToken, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroNaoAutenticado);
      expect(amb.auditoria.acoes()).toContain('SESSAO_REUSO_DETECTADO');
    });

    it('expira a sessão por ociosidade', async () => {
      const r = await entrar();
      amb.relogio.avancarMinutos(481);
      await expect(auth.renovar(r.refreshToken, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroNaoAutenticado);
    });

    it('logout revoga a sessão e invalida o access token', async () => {
      const r = await entrar();
      const ator = await auth.autenticar(r.resposta.access_token);
      await auth.sair(ator, CLIENTE_TESTE);
      await expect(auth.autenticar(r.resposta.access_token)).rejects.toBeInstanceOf(ErroNaoAutenticado);
      await expect(auth.renovar(r.refreshToken, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroNaoAutenticado);
    });

    it('lista sessões próprias e encerra outra sessão', async () => {
      const a = await entrar();
      const b = await entrar();
      const ator = await auth.autenticar(a.resposta.access_token);
      const sessoes = await auth.listarSessoes(ator);
      expect(sessoes).toHaveLength(2);
      const outra = sessoes.find((s) => !s.atual);
      expect(outra).toBeDefined();
      await auth.encerrarSessao(ator, outra?.id ?? 0, CLIENTE_TESTE);
      await expect(auth.autenticar(b.resposta.access_token)).rejects.toBeInstanceOf(ErroNaoAutenticado);
    });

    it('usuário inativado perde o acesso na próxima requisição', async () => {
      const r = await entrar();
      amb.banco.usuario(ana).situacao = SituacaoUsuario.INATIVO;
      await expect(auth.autenticar(r.resposta.access_token)).rejects.toBeInstanceOf(ErroNaoAutenticado);
    });
  });

  describe('recuperação e troca de senha', () => {
    function tokenDoEmail(): string {
      const texto = amb.email.enviadas.at(-1)?.texto ?? '';
      const token = /token=([^\s)]+)/.exec(texto)?.[1];
      if (!token) throw new Error('e-mail sem token');
      return decodeURIComponent(token);
    }

    it('responde de forma neutra e só envia e-mail para usuário existente', async () => {
      const m1 = await auth.esqueciSenha({ empresa: 'alfa', email: 'ninguem@alfa.test' }, CLIENTE_TESTE);
      const m2 = await auth.esqueciSenha({ empresa: 'gama', email: 'ana@alfa.test' }, CLIENTE_TESTE);
      const m3 = await auth.esqueciSenha({ empresa: 'alfa', email: 'ana@alfa.test' }, CLIENTE_TESTE);
      expect(new Set([m1, m2, m3]).size).toBe(1);
      expect(amb.email.enviadas).toHaveLength(1);
    });

    it('token de uso único: redefine a senha, revoga sessões e não pode ser reutilizado', async () => {
      const sessao = await entrar();
      await auth.esqueciSenha({ empresa: 'alfa', email: 'ana@alfa.test' }, CLIENTE_TESTE);
      const token = tokenDoEmail();
      await auth.redefinirSenha({ token, nova_senha: NOVA_SENHA }, CLIENTE_TESTE);
      await expect(auth.renovar(sessao.refreshToken, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroNaoAutenticado);
      await expect(entrar('ana@alfa.test', 'alfa', NOVA_SENHA)).resolves.toBeTruthy();
      await expect(auth.redefinirSenha({ token, nova_senha: 'Outra-Senha-Longa-99' }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
    });

    it('token expira em 30 minutos', async () => {
      await auth.esqueciSenha({ empresa: 'alfa', email: 'ana@alfa.test' }, CLIENTE_TESTE);
      amb.relogio.avancarMinutos(31);
      await expect(auth.redefinirSenha({ token: tokenDoEmail(), nova_senha: NOVA_SENHA }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
    });

    it('usuário provisionado sem credencial define a primeira senha pela recuperação', async () => {
      const novo = amb.banco.criarUsuario(empresaA, 'novo@alfa.test', [], { credencial: null, situacao: SituacaoUsuario.PRIMEIRO_ACESSO });
      await auth.esqueciSenha({ empresa: 'alfa', email: 'novo@alfa.test' }, CLIENTE_TESTE);
      await auth.redefinirSenha({ token: tokenDoEmail(), nova_senha: NOVA_SENHA }, CLIENTE_TESTE);
      expect(amb.banco.usuario(novo).situacao).toBe(SituacaoUsuario.ATIVO);
      await expect(entrar('novo@alfa.test', 'alfa', NOVA_SENHA)).resolves.toBeTruthy();
    });

    it('aplica a política de senha (mínimo 12 e lista de senhas comuns)', async () => {
      const ator = await auth.autenticar((await entrar()).resposta.access_token);
      await expect(auth.trocarSenha(ator, { senha_atual: SENHA_VALIDA, nova_senha: 'curta' }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
      await expect(auth.trocarSenha(ator, { senha_atual: SENHA_VALIDA, nova_senha: '123456789012' }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
      await auth.trocarSenha(ator, { senha_atual: SENHA_VALIDA, nova_senha: NOVA_SENHA }, CLIENTE_TESTE);
      await expect(entrar('ana@alfa.test', 'alfa', NOVA_SENHA)).resolves.toBeTruthy();
    });
  });

  describe('parâmetros de segurança da empresa (RF-ADM-08)', () => {
    const configurar = (valores: Partial<Record<string, number | null>>): void => {
      amb.w04.parametros.valores.set(`${empresaA}:${ChaveParametro.SEGURANCA}`, {
        sessao_inatividade_minutos: 720,
        senha_tamanho_minimo: 12,
        senha_expira_dias: null,
        tentativas_bloqueio: 5,
        mfa_obrigatorio_administradores: false,
        ...valores,
      });
    };
    const minutosDeSessao = (r: ResultadoSessao): number => (r.refreshExpiraEm.getTime() - amb.relogio.agora().getTime()) / 60_000;

    it('encurta a inatividade no login e no uso da sessão, sem passar do teto do servidor', async () => {
      configurar({});
      expect(minutosDeSessao(await entrar())).toBe(480);
      configurar({ sessao_inatividade_minutos: 20 });
      const r = await entrar();
      expect(minutosDeSessao(r)).toBe(20);
      expect(minutosDeSessao(await entrar('bruno@beta.test', 'beta'))).toBe(480);
      const sessao = amb.banco.sessoes.find((s) => s.empresaId === empresaA && s.expiraEm.getTime() === r.refreshExpiraEm.getTime());
      if (!sessao) throw new Error('sessão ausente');
      sessao.ultimoUsoEm = amb.relogio.agora();
      amb.relogio.avancarMinutos(10);
      await auth.autenticar(r.resposta.access_token);
      expect(sessao.expiraEm.getTime() - amb.relogio.agora().getTime()).toBe(20 * 60_000);
    });

    it('usa o número de tentativas configurado para bloquear', async () => {
      configurar({ tentativas_bloqueio: 4 });
      const errar = (): Promise<void> => falhaGenerica(auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: 'errada' }, CLIENTE_TESTE));
      for (let i = 0; i < 3; i++) await errar();
      expect(amb.banco.credencial(ana)?.bloqueadoAte).toBeNull();
      await errar();
      expect(amb.banco.credencial(ana)?.bloqueadoAte).toBeInstanceOf(Date);
    });

    it('exige o tamanho mínimo configurado, nunca abaixo de 12', async () => {
      const ator = await auth.autenticar((await entrar()).resposta.access_token);
      const trocar = (nova_senha: string): Promise<void> => auth.trocarSenha(ator, { senha_atual: SENHA_VALIDA, nova_senha }, CLIENTE_TESTE);
      configurar({ senha_tamanho_minimo: 30 });
      await expect(trocar(NOVA_SENHA)).rejects.toBeInstanceOf(ErroValidacao);
      configurar({ senha_tamanho_minimo: 8 });
      await expect(trocar('Serena-7')).rejects.toBeInstanceOf(ErroValidacao);
      await expect(trocar(NOVA_SENHA)).resolves.toBeUndefined();
    });

    it('senha vencida exige troca no login; a troca reinicia o prazo', async () => {
      configurar({ senha_expira_dias: 30 });
      const credencial = amb.banco.credencial(ana);
      if (!credencial) throw new Error('credencial ausente');
      credencial.senhaAlteradaEm = new Date(amb.relogio.agora().getTime() - 29 * 86_400_000);
      expect((await entrar()).resposta.exige_troca_senha).toBe(false);
      credencial.senhaAlteradaEm = new Date(amb.relogio.agora().getTime() - 31 * 86_400_000);
      const r = await entrar();
      expect(r.resposta.exige_troca_senha).toBe(true);
      const ator = await auth.autenticar(r.resposta.access_token);
      expect(ator.exigeTrocaSenha).toBe(true);
      await auth.trocarSenha(ator, { senha_atual: SENHA_VALIDA, nova_senha: NOVA_SENHA }, CLIENTE_TESTE);
      expect((await entrar('ana@alfa.test', 'alfa', NOVA_SENHA)).resposta.exige_troca_senha).toBe(false);
    });
  });

  describe('MFA TOTP', () => {
    it('ativa, confirma e passa a exigir o segundo fator no login', async () => {
      const ator = await auth.autenticar((await entrar()).resposta.access_token);
      const ativacao = await auth.ativarMfa(ator, CLIENTE_TESTE);
      expect(ativacao.uri_otpauth).toContain('otpauth://totp/');
      await expect(auth.confirmarMfa(ator, '000000', CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
      await auth.confirmarMfa(ator, CODIGO_TOTP_VALIDO, CLIENTE_TESTE);

      const etapa1 = await auth.login({ empresa: 'alfa', email: 'ana@alfa.test', senha: SENHA_VALIDA }, CLIENTE_TESTE);
      expect(etapa1.etapa).toBe(EtapaLogin.MFA_REQUERIDO);
      if (etapa1.etapa !== EtapaLogin.MFA_REQUERIDO || etapa1.resposta.etapa !== EtapaLogin.MFA_REQUERIDO) return;
      const desafio = etapa1.resposta.desafio_mfa;
      await falhaGenerica(auth.loginMfa({ desafio_mfa: desafio, codigo: '000000' }, CLIENTE_TESTE));
      const sessao = await auth.loginMfa({ desafio_mfa: desafio, codigo: CODIGO_TOTP_VALIDO }, CLIENTE_TESTE);
      expect(sessao.resposta.access_token).toBeTruthy();
    });
  });

  describe('termos', () => {
    it('sinaliza termos pendentes e registra o aceite', async () => {
      amb.banco.termos.push({
        empresaId: empresaA,
        id: 77,
        tipo: TipoTermo.TERMOS_USO,
        versao: 1,
        titulo: 'Termos de uso',
        conteudoHtml: '<p>Termos</p>',
        vigenteDesde: new Date('2026-01-01'),
      });
      const r = await entrar();
      expect(r.resposta.termos_pendentes).toBe(true);
      const ator: UsuarioAutenticado = await auth.autenticar(r.resposta.access_token);
      expect(await auth.termosPendentes(ator)).toHaveLength(1);
      await expect(auth.aceitarTermos(ator, { termo_versao_ids: [999] }, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroValidacao);
      await auth.aceitarTermos(ator, { termo_versao_ids: [77] }, CLIENTE_TESTE);
      expect(await auth.termosPendentes(ator)).toHaveLength(0);
      expect(amb.auditoria.acoes()).toContain('TERMOS_ACEITOS');
    });
  });
});
