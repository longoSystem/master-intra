import { AcaoPermissao, ModuloCodigo, type ContadoresInicioDto } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { FontePerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ContadorConvites } from '../agenda/ports.js';
import type { RepositorioNotificacoes } from '../notificacoes/ports.js';
import type { FonteContadoresInicio } from './ports.js';

/** Contadores da página inicial (RN-INI-02): só o que o usuário pode abrir e que pede ação. */
export class ServicoInicio {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly fonte: FonteContadoresInicio,
    private readonly notificacoes: RepositorioNotificacoes,
    private readonly convitesAgenda: ContadorConvites,
    private readonly perfis: FontePerfilVisibilidade,
    private readonly verificador: VerificadorModulo,
    private readonly relogio: Relogio,
  ) {}

  contadores(ator: UsuarioAutenticado): Promise<ContadoresInicioDto> {
    return this.uow.executar(
      ator.empresaId,
      async (ctx) => {
        let avisos = 0;
        if (this.verificador.podeNoModulo(ator, ModuloCodigo.AVI, AcaoPermissao.VISUALIZAR)) {
          const perfil = await this.perfis.perfil(ctx, ator.usuarioId);
          if (perfil) avisos = await this.fonte.contarAvisosPendentes(ctx, perfil, this.relogio.agora());
        }
        const notificacoes = this.verificador.podeNoModulo(ator, ModuloCodigo.NOT, AcaoPermissao.PROPRIOS)
          ? await this.notificacoes.contarNaoLidas(ctx, ator.usuarioId)
          : 0;
        const agenda = this.verificador.podeNoModulo(ator, ModuloCodigo.AGE, AcaoPermissao.PROPRIOS)
          ? await this.convitesAgenda.contar(ctx, ator.usuarioId, this.relogio.agora())
          : 0;
        return { avisos, agenda, notificacoes };
      },
      { usuarioId: ator.usuarioId },
    );
  }
}
