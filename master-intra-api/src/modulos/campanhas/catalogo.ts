import type { CampanhaProntaDto } from '@master-intra/contratos';

type Pronta = Omit<CampanhaProntaDto, 'adotada'>;
const p = (codigo: string, nome: string, cor: string, [diaInicio, mesInicio, diaFim, mesFim]: [number, number, number, number], descricao: string, titulo: string, texto: string): Pronta => ({
  codigo,
  nome,
  descricao,
  cor,
  dia_inicio: diaInicio,
  mes_inicio: mesInicio,
  dia_fim: diaFim,
  mes_fim: mesFim,
  modelo_titulo: titulo,
  modelo_html: `<p>${texto}</p>`,
});

/** Campanhas prontas (RF-CPA-03): textos próprios, editáveis depois da adoção. */
export const CAMPANHAS_PRONTAS: readonly Pronta[] = [
  p('JANEIRO_BRANCO', 'Janeiro Branco', '#B0BEC5', [1, 1, 31, 1], 'Cuidado com a saúde mental.', '{{campanha}}: comece o ano cuidando da mente', 'Reserve um tempo para perceber como você está. Conversar com alguém de confiança ou procurar ajuda profissional também é cuidar da saúde.'),
  p('DIA_MULHER', 'Dia Internacional da Mulher', '#8E24AA', [8, 3, 8, 3], 'Respeito e igualdade no trabalho.', '{{campanha}}', 'Hoje reforçamos nosso compromisso com respeito, segurança e oportunidades iguais. Isso se constrói nas atitudes de todos os dias.'),
  p('ABRIL_VERDE', 'Abril Verde', '#2E7D32', [1, 4, 30, 4], 'Saúde e segurança no trabalho.', '{{campanha}}: segurança em primeiro lugar', 'Use os equipamentos de proteção, siga os procedimentos e avise sobre situações de risco. Prevenir acidentes é tarefa de todos.'),
  p('MAIO_AMARELO', 'Maio Amarelo', '#F9A825', [1, 5, 31, 5], 'Segurança no trânsito.', '{{campanha}}: atenção no trânsito', 'No caminho de ida e volta, respeite os limites de velocidade, use o cinto e deixe o celular guardado.'),
  p('JUNHO_VERMELHO', 'Junho Vermelho', '#C62828', [1, 6, 30, 6], 'Incentivo à doação de sangue.', '{{campanha}}: doe sangue', 'Uma doação pode ajudar mais de uma pessoa. Consulte o hemocentro mais próximo e confira as condições para doar.'),
  p('AGOSTO_LILAS', 'Agosto Lilás', '#9575CD', [1, 8, 31, 8], 'Enfrentamento à violência contra a mulher.', '{{campanha}}: violência não se cala', 'Se você ou alguém que conhece precisa de ajuda, ligue 180. A ligação é gratuita e funciona 24 horas.'),
  p('SETEMBRO_AMARELO', 'Setembro Amarelo', '#FBC02D', [1, 9, 30, 9], 'Prevenção do suicídio e valorização da vida.', '{{campanha}}: conversar ajuda', 'Escute sem julgar e ofereça companhia. Para apoio emocional gratuito e sigiloso, ligue 188 a qualquer hora.'),
  p('OUTUBRO_ROSA', 'Outubro Rosa', '#EC407A', [1, 10, 31, 10], 'Prevenção do câncer de mama.', '{{campanha}}: cuide-se', 'Conheça seu corpo, mantenha as consultas em dia e converse com um profissional de saúde sobre os exames indicados para você.'),
  p('NOVEMBRO_AZUL', 'Novembro Azul', '#1565C0', [1, 11, 30, 11], 'Saúde do homem.', '{{campanha}}: saúde é assunto de homem', 'Adiar consulta não resolve. Marque uma avaliação e converse com um profissional de saúde sobre prevenção.'),
  p('CONSCIENCIA_NEGRA', 'Dia da Consciência Negra', '#5D4037', [20, 11, 20, 11], 'Igualdade racial e respeito à diversidade.', '{{campanha}}', 'Um convite para reconhecer histórias, combater o racismo e construir um ambiente de trabalho mais justo.'),
  p('DEZEMBRO_VERMELHO', 'Dezembro Vermelho', '#D32F2F', [1, 12, 31, 12], 'Prevenção ao HIV e a outras infecções sexualmente transmissíveis.', '{{campanha}}: informação protege', 'Previna-se, faça o teste e trate todas as pessoas com respeito. Informação combate a doença e o preconceito.'),
];
