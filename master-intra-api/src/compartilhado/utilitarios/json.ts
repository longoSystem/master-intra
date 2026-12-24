import type { ValorJson } from '../ports/index.js';

/** Converte um DTO em JSON serializável (remove `undefined`, Date → ISO) para auditoria/payloads. */
export function paraJson(valor: object): ValorJson {
  return JSON.parse(JSON.stringify(valor)) as ValorJson;
}
