/**
 * Diz ao CRM quem entrou na aula e quem saiu, pelo WebHook do webinar (Início › WebHook).
 * Corre a cada minuto com a fila (`/api/public/run-jobs`).
 *
 * Quem faltou não tem envio próprio: é quem se inscreveu (evento «registration») e nunca teve entrada.
 * O CRM que hoje recebe isto trata qualquer evento que não conhece como entrada: uma «falta» enviada
 * com outro nome ficava lá como presença (visto a 10/12/2026). Só enviar faltas com um nome que o
 * destino conheça.
 *
 * As marcas ficam no participante: `crm_joined_sent_at` (entrada enviada) e `crm_left_sent_at`
 * (saída enviada).
 *
 * Cada envio é reservado primeiro (a marca só entra se ainda estava vazia), para duas passagens ao mesmo
 * tempo não enviarem em duplicado. Se o CRM não aceitar, a marca sai e a passagem seguinte tenta outra vez;
 * o resto desse webinar espera por ela, para um destino em baixo não gastar o tempo dos outros.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  IDLE_MS,
  PRESENCE_WINDOW_DAYS,
  cameBack,
  presenceBody,
  type PresenceKind,
} from "@/lib/crm-presence";
import { isHttpUrl } from "@/lib/utils";

type Hook = { id: string; title: string | null; url: string };
type Marks = { crm_joined_sent_at?: string | null; crm_left_sent_at?: string | null };
type Failure = { webinar_id: string; kind: PresenceKind; status: number | null };

const PERSON = "id, webinar_id, name, email, phone";

async function post(url: string, body: unknown): Promise<{ ok: boolean; status: number | null }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    void response.body?.cancel().catch(() => {});
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: null };
  }
}

/** Corre as tarefas com poucas de cada vez: o CRM recebe um fio, não uma rajada. */
async function pool<T>(items: readonly T[], size: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await work(items[next++] as T);
    }),
  );
}

export async function flushCrmPresence({ limit = 120, budgetMs = 20_000 } = {}) {
  const started = Date.now();
  const sent: Record<PresenceKind, number> = { join: 0, leave: 0 };
  const failures: Failure[] = [];
  const result = () => ({ ...sent, failures });

  const { data: webinars, error } = await supabaseAdmin
    .from("webinars")
    .select("id, public_title, webhook_url")
    .eq("webhook_enabled", true)
    .not("webhook_url", "is", null);
  if (error) throw new Error(`Presença para o CRM: ${error.message}`);
  const hooks = new Map<string, Hook>();
  for (const w of webinars ?? []) {
    const url = (w.webhook_url ?? "").trim();
    if (isHttpUrl(url)) hooks.set(w.id, { id: w.id, title: w.public_title, url });
  }
  if (hooks.size === 0) return result();
  const ids = [...hooks.keys()];
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const since = iso(now - PRESENCE_WINDOW_DAYS * 86_400_000);

  /** Webinars cujo destino falhou nesta passagem. */
  const down = new Set<string>();
  const outOfTime = () => Date.now() - started > budgetMs;

  /** Reserva, envia e, se o destino recusar, liberta. */
  async function deliver(
    kind: PresenceKind,
    row: { id: string; webinar_id: string },
    body: (hook: Hook) => unknown,
    mark: Marks,
    undo: Marks,
  ) {
    const hook = hooks.get(row.webinar_id);
    if (!hook || down.has(row.webinar_id) || outOfTime()) return;
    let claim = supabaseAdmin.from("participants").update(mark).eq("id", row.id);
    claim = kind === "leave" ? claim.is("crm_left_sent_at", null) : claim.is("crm_joined_sent_at", null);
    const { data: claimed, error: claimError } = await claim.select("id");
    if (claimError || !claimed?.length) return;
    const outcome = await post(hook.url, body(hook));
    if (outcome.ok) {
      sent[kind] += 1;
      return;
    }
    down.add(row.webinar_id);
    failures.push({ webinar_id: row.webinar_id, kind, status: outcome.status });
    await supabaseAdmin.from("participants").update(undo).eq("id", row.id);
  }

  // Quem voltou à sala depois de a saída ter sido enviada: fica outra vez por sair.
  const { data: back } = await supabaseAdmin
    .from("participants")
    .select("id, last_progress_at, crm_left_sent_at")
    .in("webinar_id", ids)
    .not("crm_joined_sent_at", "is", null)
    .not("crm_left_sent_at", "is", null)
    .gte("last_progress_at", iso(now - IDLE_MS))
    .limit(1000);
  const returned = (back ?? []).filter(cameBack).map((row) => row.id);
  if (returned.length) {
    await supabaseAdmin.from("participants").update({ crm_left_sent_at: null }).in("id", returned);
  }

  // Entrou: a sala já deu sinal de que o vídeo correu.
  const { data: joins, error: joinError } = await supabaseAdmin
    .from("participants")
    .select(`${PERSON}, first_progress_at`)
    .in("webinar_id", ids)
    .is("crm_joined_sent_at", null)
    .gte("first_progress_at", since)
    .not("email", "is", null)
    .not("email", "like", "%@sala.local")
    .order("first_progress_at")
    .limit(limit);
  if (joinError) throw new Error(`Presença para o CRM (entradas): ${joinError.message}`);
  await pool(joins ?? [], 6, (row) =>
    deliver(
      "join",
      row,
      (hook) => presenceBody("join", row, hook, row.first_progress_at),
      { crm_joined_sent_at: iso(Date.now()), crm_left_sent_at: null },
      { crm_joined_sent_at: null },
    ),
  );

  // Saiu: a entrada foi enviada e a sala não dá sinal há mais de três minutos.
  const { data: leaves, error: leaveError } = await supabaseAdmin
    .from("participants")
    .select(`${PERSON}, last_progress_at, actual_watch_seconds`)
    .in("webinar_id", ids)
    .not("crm_joined_sent_at", "is", null)
    .is("crm_left_sent_at", null)
    .gte("last_progress_at", since)
    .lt("last_progress_at", iso(now - IDLE_MS))
    .order("last_progress_at")
    .limit(limit);
  if (leaveError) throw new Error(`Presença para o CRM (saídas): ${leaveError.message}`);
  await pool(leaves ?? [], 6, (row) =>
    deliver(
      "leave",
      row,
      (hook) =>
        presenceBody("leave", row, hook, row.last_progress_at, {
          watched_seconds: Math.round(row.actual_watch_seconds ?? 0),
        }),
      { crm_left_sent_at: iso(Date.now()) },
      { crm_left_sent_at: null },
    ),
  );

  return result();
}
