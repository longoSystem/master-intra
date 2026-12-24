import type { Relogio } from '../ports/index.js';

export const relogioSistema: Relogio = { agora: () => new Date() };
