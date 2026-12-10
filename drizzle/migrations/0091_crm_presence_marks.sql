-- As marcas dos envios de presença para o CRM (WebHook do webinar): entrou e saiu.
-- Já existem em produção (vieram do projecto antigo, com a função crm_presence_flush, que nada chama
-- desde 11/10/2026). Ficam aqui para a cadeia de migrações do repositório as criar também; em produção
-- esta migração não muda nada. Quem as usa agora é `src/lib/crm-presence.server.ts`.
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS crm_joined_sent_at timestamptz;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS crm_left_sent_at timestamptz;
