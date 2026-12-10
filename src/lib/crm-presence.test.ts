import { describe, expect, it } from "vitest";
import { cameBack, presenceBody } from "./crm-presence";

const person = { id: "p1", name: "Ana", email: " Ana@Exemplo.com ", phone: "+244900000000" };
const webinar = { id: "w1", title: "Aula" };

describe("presença para o CRM", () => {
  it("entrada e saída seguem o formato que o CRM já recebia", () => {
    const join = presenceBody("join", person, webinar, "2026-12-01T20:31:00Z");
    expect(join).toMatchObject({
      event: "join",
      action: "join",
      status: "entrou",
      name: "Ana",
      email: "ana@exemplo.com",
      phone: "+244900000000",
      occurred_at: "2026-12-01T20:31:00Z",
      webinar_id: "w1",
      webinar: "Aula",
    });
    const leave = presenceBody("leave", person, webinar, "2026-12-01T21:40:00Z", { watched_seconds: 4100 });
    expect(leave).toMatchObject({ event: "leave", status: "saiu", watched_seconds: 4100 });
  });

  it("quem volta depois de a saída ter sido enviada fica outra vez por sair", () => {
    expect(cameBack({ last_progress_at: "2026-12-01T21:10:00Z", crm_left_sent_at: "2026-12-01T21:00:00Z" })).toBe(true);
    expect(cameBack({ last_progress_at: "2026-12-01T20:50:00Z", crm_left_sent_at: "2026-12-01T21:00:00Z" })).toBe(false);
    expect(cameBack({ last_progress_at: null, crm_left_sent_at: "2026-12-01T21:00:00Z" })).toBe(false);
  });
});
