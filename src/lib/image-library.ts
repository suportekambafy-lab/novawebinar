/**
 * As imagens já carregadas pela organização (fotos, capas, imagens de oferta e fundos), para voltar a
 * usar uma sem a carregar outra vez. Vivem no bucket `webinar-covers`, em `<webinar id>/<ficheiro>`;
 * as regras do Storage só deixam ler as pastas dos webinars da própria organização.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "webinar-covers";
/** A mesma validade dos endereços guardados ao carregar (5 anos). */
const SIGNED_SECONDS = 60 * 60 * 24 * 365 * 5;
/** Quantas imagens a escolha mostra: as mais recentes. */
export const LIBRARY_LIMIT = 60;

export type StoredImage = { path: string; createdAt: string };
export type LibraryImage = StoredImage & { url: string };

/** As mais recentes primeiro, sem repetir caminhos e só até ao limite. */
export function newestImages(images: readonly StoredImage[], limit = LIBRARY_LIMIT): StoredImage[] {
  const seen = new Set<string>();
  return [...images]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .filter((image) => (seen.has(image.path) ? false : (seen.add(image.path), true)))
    .slice(0, limit);
}

/** O caminho no Storage de um endereço assinado (`…/object/sign/<bucket>/<caminho>?token=…`), ou null. */
export function storedImagePath(url: string): string | null {
  const match = /\/storage\/v1\/object\/(?:sign|public)\/[^/]+\/([^?]+)/.exec(url);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/** A imagem escolhida é esta? Cada endereço assinado tem um token diferente: compara-se o caminho. */
export function isSameStoredImage(url: string | null | undefined, path: string): boolean {
  return Boolean(url) && storedImagePath(url ?? "") === path;
}

async function listOrganizationImages(organizationId: string): Promise<LibraryImage[]> {
  const { data: webinars, error } = await supabase
    .from("webinars")
    .select("id")
    .eq("organization_id", organizationId);
  if (error) throw error;

  const folders = await Promise.all(
    (webinars ?? []).map(async ({ id }) => {
      const { data, error: listError } = await supabase.storage
        .from(BUCKET)
        .list(id, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
      if (listError) throw listError;
      return (data ?? [])
        // Sem `id` é uma subpasta; o ficheiro vazio é o marcador que o painel do Supabase cria.
        .filter((item) => item.id && item.name !== ".emptyFolderPlaceholder")
        .map((item) => ({ path: `${id}/${item.name}`, createdAt: item.created_at ?? "" }));
    }),
  );
  const newest = newestImages(folders.flat());
  if (newest.length === 0) return [];

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      newest.map((image) => image.path),
      SIGNED_SECONDS,
    );
  if (signError) throw signError;
  const urls = new Map((signed ?? []).map((item) => [item.path, item.signedUrl]));
  return newest.flatMap((image) => {
    const url = urls.get(image.path);
    return url ? [{ ...image, url }] : [];
  });
}

export const IMAGE_LIBRARY_KEY = "image-library";

/** Só pede a lista quando a escolha está aberta. */
export function useImageLibrary(organizationId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [IMAGE_LIBRARY_KEY, organizationId],
    enabled: enabled && Boolean(organizationId),
    staleTime: 60_000,
    queryFn: () => (organizationId ? listOrganizationImages(organizationId) : []),
  });
}
