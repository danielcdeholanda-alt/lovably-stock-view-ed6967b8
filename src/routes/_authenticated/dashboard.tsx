import { createFileRoute } from "@tanstack/react-router";
import { Kpis } from "@/components/estoque/Kpis";
import { MapaEstoque } from "@/components/estoque/MapaEstoque";
import { Graficos } from "@/components/estoque/Graficos";

import { AgrupamentoProdutos } from "@/components/estoque/AgrupamentoProdutos";
import { TabelaEstoque } from "@/components/estoque/TabelaEstoque";
import { PainelMovimentacao } from "@/components/estoque/PainelMovimentacao";
import { VencimentosPainel } from "@/components/estoque/VencimentosPainel";
import { useEstoque } from "@/lib/estoque-queries";
import { useEstrutura } from "@/lib/estrutura-queries";
import { HOJE } from "@/data/estoque";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Painel de Estoque | Mapa de Paletes" },
      {
        name: "description",
        content:
          "Painel de controle de estoque: mapa de paletes por área e rua, ocupação do galpão, curva de validade e lista FIFO das posições.",
      },
      { property: "og:title", content: "Painel de Estoque | Mapa de Paletes" },
      {
        property: "og:description",
        content: "Mapa de paletes por área, rua e posição, com ocupação e alertas de validade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Painel,
});

function Painel() {
  const { galpaoId, galpao, areas, carregando } = useEstrutura();
  const { data: itens = [], isLoading, error } = useEstoque(galpaoId);
  const aguardandoDados = isLoading || carregando;

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight">Visão geral do estoque</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {galpao?.nome ?? "Galpão"} · {areas.length} área(s) ·{" "}
            {areas.join(", ") || "sem áreas cadastradas"}
          </p>
        </div>
        <p className="rounded-full border border-border/70 bg-card px-3 py-1 font-mono text-xs text-muted-foreground">
          Referência: {HOJE.toLocaleDateString("pt-BR", { timeZone: "UTC" })}
        </p>
      </div>

      {error && (
        <p className="rounded-md border border-dead/40 bg-dead/10 px-4 py-3 text-sm text-dead">
          Não foi possível carregar o estoque: {(error as Error).message}
        </p>
      )}

      {aguardandoDados ? (
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando estoque">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, indice) => (
              <Skeleton key={indice} className="h-40 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-[560px] rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
          <div className="grid gap-3 lg:grid-cols-5">
            <Skeleton className="h-80 rounded-xl lg:col-span-3" />
            <Skeleton className="h-80 rounded-xl lg:col-span-2" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
          <p role="status" className="text-xs text-muted-foreground">
            Carregando dados…
          </p>
        </div>
      ) : (
        <>
          <Kpis itens={itens} />
          <PainelMovimentacao itens={itens} />
          <MapaEstoque itens={itens} />
          <VencimentosPainel itens={itens} />
          <Graficos itens={itens} />
          <AgrupamentoProdutos itens={itens} />
          <TabelaEstoque itens={itens} />
        </>
      )}
    </main>
  );
}
