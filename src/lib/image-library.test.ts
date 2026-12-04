import { describe, expect, it } from "vitest";
import { isSameStoredImage, newestImages, storedImagePath } from "./image-library";

describe("imagens já carregadas", () => {
  it("mostra as mais recentes primeiro, sem repetir e até ao limite", () => {
    const images = [
      { path: "w1/a.webp", createdAt: "2026-01-01T10:00:00Z" },
      { path: "w2/c.webp", createdAt: "2026-03-01T10:00:00Z" },
      { path: "w1/b.webp", createdAt: "2026-02-01T10:00:00Z" },
      { path: "w2/c.webp", createdAt: "2026-03-01T10:00:00Z" },
    ];
    expect(newestImages(images, 2).map((i) => i.path)).toEqual(["w2/c.webp", "w1/b.webp"]);
    expect(newestImages(images)).toHaveLength(3);
  });

  it("lê o caminho de um endereço assinado", () => {
    const url = "https://abc123.supabase.co/storage/v1/object/sign/webinar-covers/w1/1791-160.webp?token=x.y.z";
    expect(storedImagePath(url)).toBe("w1/1791-160.webp");
    expect(storedImagePath("https://abc123.supabase.co/storage/v1/object/sign/webinar-covers/w1/a%20b.png?token=x")).toBe("w1/a b.png");
    expect(storedImagePath("https://exemplo.com/foto.png")).toBeNull();
  });

  it("reconhece a imagem em uso, seja qual for o token", () => {
    const url = "https://abc123.supabase.co/storage/v1/object/sign/webinar-covers/w1/a.webp?token=outro";
    expect(isSameStoredImage(url, "w1/a.webp")).toBe(true);
    expect(isSameStoredImage(url, "w1/b.webp")).toBe(false);
    expect(isSameStoredImage("", "w1/a.webp")).toBe(false);
  });
});
