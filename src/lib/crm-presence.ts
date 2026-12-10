/**
 * Presença para o CRM, pelo WebHook do webinar (Início › WebHook): o que se envia quando a pessoa
 * entra na aula e quando sai, no formato que o CRM já recebia (event, action, status em português).
 * Só as contas; as leituras e os envios estão em `crm-presence.server.ts`.
 */
export type PresenceKind = "join" | "leave";

export const PRESENCE_STATUS: Record<PresenceKind, string> = {
  join: "entrou",
  leave: "saiu",
};

/** Só se olha para trás até aqui: é o que limita as leituras e o que se recupera de um envio parado. */
export const PRESENCE_WINDOW_DAYS = 30;
/** Sem sinal da sala há mais disto: saiu. */
export const IDLE_MS = 3 * 60_000;

export type PresencePerson = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
};

export function presenceBody(
  kind: PresenceKind,
  person: PresencePerson,
  webinar: { id: string; title: string | null },
  occurredAt: string | null,
  extra: Record<string, unknown> = {},
) {
  return {
    event: kind,
    action: kind,
    status: PRESENCE_STATUS[kind],
    name: person.name,
    email: person.email?.trim().toLowerCase() ?? null,
    phone: person.phone,
    occurred_at: occurredAt,
    webinar_id: webinar.id,
    webinar: webinar.title,
    participant_id: person.id,
    ...extra,
    sent_at: new Date().toISOString(),
  };
}

/**
 * A pessoa voltou depois de se ter enviado a saída: o sinal da sala é mais recente do que o envio.
 * Volta a ficar «na sala», para a saída seguinte levar o tempo visto certo.
 */
export const cameBack = (row: { last_progress_at: string | null; crm_left_sent_at: string | null }) =>
  Boolean(row.last_progress_at && row.crm_left_sent_at && row.last_progress_at > row.crm_left_sent_at);
