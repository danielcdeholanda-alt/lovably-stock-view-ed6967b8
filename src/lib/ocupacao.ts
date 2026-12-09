/** Percentual real para barras; arredondamento somente na apresentação. */
export function percentualOcupacao(ocupados: number, capacidade: number): number {
  return capacidade > 0 ? (ocupados / capacidade) * 100 : 0;
}

export function formatarOcupacao(percentual: number): string {
  return `${percentual.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}
