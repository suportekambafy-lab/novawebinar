/**
 * Escolher uma imagem: carregar do computador ou voltar a usar uma que a organização já carregou
 * (noutro campo ou noutro webinar). Abre no lugar do seletor de ficheiros do navegador.
 */
import { useRef } from "react";
import { Check, ImageIcon, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/lib/data";
import { isSameStoredImage, useImageLibrary } from "@/lib/image-library";
import { cn } from "@/lib/utils";

/** Um ficheiro novo, a carregar; ou o endereço de uma imagem já carregada, a usar como está. */
export type ImageChoice = File | { url: string };

export function ImagePicker({
  open,
  onClose,
  onChoose,
  current,
  title = "Escolher imagem",
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (choice: ImageChoice) => void;
  /** A imagem em uso neste campo, para a marcar na lista. */
  current?: string | null | undefined;
  title?: string;
}) {
  const file = useRef<HTMLInputElement>(null);
  const { data: workspace } = useWorkspace();
  const library = useImageLibrary(workspace?.organizationId, open);
  const images = library.data ?? [];
  const choose = (choice: ImageChoice) => {
    onChoose(choice);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-[560px] flex-col gap-4">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Carregue uma imagem nova ou use uma que já carregou.</DialogDescription>
        </DialogHeader>

        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) choose(picked);
          }}
        />
        <Button variant="outline" className="w-full" onClick={() => file.current?.click()}>
          <Upload />
          Carregar do computador
        </Button>

        <div className="grid min-h-0 gap-2">
          <span className="text-[13px] font-medium">Já carregadas</span>
          {library.isPending ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-busy="true" aria-label="A procurar as suas imagens">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="aspect-square w-full rounded-lg" />
              ))}
            </div>
          ) : library.isError ? (
            <p className="py-6 text-[13px] text-muted-foreground">
              Não foi possível ver as imagens já carregadas.{" "}
              <button type="button" className="font-medium text-foreground underline" onClick={() => void library.refetch()}>
                Tentar de novo
              </button>
            </p>
          ) : images.length === 0 ? (
            <p className="py-6 text-[13px] text-muted-foreground">
              <ImageIcon className="mr-1 inline size-3.5" />
              Ainda não carregou imagens. As que carregar ficam aqui para voltar a usar.
            </p>
          ) : (
            <ul className="scrollbar-thin -mr-2 grid max-h-[min(360px,50dvh)] grid-cols-3 gap-2 overflow-y-auto pr-2 sm:grid-cols-4">
              {images.map((image) => {
                const active = isSameStoredImage(current, image.path);
                return (
                  <li key={image.path}>
                    <button
                      type="button"
                      aria-label={active ? "Imagem em uso" : "Usar esta imagem"}
                      aria-pressed={active}
                      onClick={() => choose({ url: image.url })}
                      className={cn(
                        "relative block aspect-square w-full cursor-pointer overflow-hidden rounded-lg bg-chip ring-1 ring-[var(--border-subtle)] transition hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground",
                        active && "ring-2 ring-foreground",
                      )}
                    >
                      <img src={image.url} alt="" loading="lazy" className="size-full object-cover" />
                      {active ? (
                        <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background">
                          <Check className="size-3.5" />
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
