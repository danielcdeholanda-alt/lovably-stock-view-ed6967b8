import { expect, test } from "bun:test";
import { formatarOcupacao, percentualOcupacao } from "./ocupacao";

test("ocupação total de 24/12694 exibe 0,2% e preserva o percentual real da barra", () => {
  const percentual = percentualOcupacao(24, 12694);
  expect(formatarOcupacao(percentual)).toBe("0,2%");
  expect(percentual).toBe((24 / 12694) * 100);
  expect(percentual).toBeGreaterThan(0);
});

test("ocupação da Área A de 24/4410 exibe 0,5% e preserva o percentual real", () => {
  const percentual = percentualOcupacao(24, 4410);
  expect(formatarOcupacao(percentual)).toBe("0,5%");
  expect(percentual).toBe((24 / 4410) * 100);
});

test("capacidade zero mantém o percentual finito em 0,0%", () => {
  expect(percentualOcupacao(0, 0)).toBe(0);
  expect(formatarOcupacao(percentualOcupacao(0, 0))).toBe("0,0%");
});
