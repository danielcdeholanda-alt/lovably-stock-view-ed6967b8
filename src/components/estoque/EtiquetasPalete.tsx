import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type DadosEtiqueta = {
  codigo: string;
  endereco: string | null;
  lote?: string | null;
  quantidade: number;
  validade: string | null;
  produtoCodigo: string;
  produtoNome: string;
  fabricacao?: string | null;
  dataEntrada?: string;
};

const data = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function htmlEtiqueta(e: DadosEtiqueta, qr: string) {
  return `<section class="et">
  <div class="topo"><b>WMS ESTOQUE</b><span>Entrada: ${(e.dataEntrada ? new Date(e.dataEntrada) : new Date()).toLocaleString("pt-BR")}</span></div>
  <img src="${qr}" alt="" />
  <div class="cod">${esc(e.codigo)}</div>
  <div class="end">ENDEREÇO: <b>${esc(e.endereco ?? "—")}</b></div>
  <div class="info">
    <div><b>PRODUTO:</b> ${esc(e.produtoCodigo)} - ${esc(e.produtoNome)}</div>
    <div><b>LOTE:</b> ${esc(e.lote || "—")} &nbsp; <b>QTD:</b> ${e.quantidade} cx</div>
    <div><b>VALIDADE:</b> ${data(e.validade)} &nbsp; <b>FAB.:</b> ${data(e.fabricacao)}</div>
  </div>
</section>`;
}

export async function imprimirEtiquetas(lista: DadosEtiqueta[]) {
  const qrs = await Promise.all(
    lista.map((e) =>
      QRCode.toDataURL(e.codigo, { margin: 1, width: 400, errorCorrectionLevel: "M" }),
    ),
  );
  const w = window.open("", "_blank", "width=500,height=600");
  if (!w) throw new Error("O navegador bloqueou a janela de impressão. Permita pop-ups.");
  w.document.write(`<!doctype html><html><head><title>Etiquetas</title><style>
@page { size: 100mm 100mm; margin: 0; }
* { box-sizing: border-box; } body { margin: 0; font-family: Arial, sans-serif; color: #000; }
.et { width: 100mm; height: 100mm; padding: 4mm; display: flex; flex-direction: column; align-items: center; page-break-after: always; overflow: hidden; }
.et:last-child { page-break-after: auto; }
.topo { width: 100%; display: flex; justify-content: space-between; font-size: 9pt; border-bottom: 1px solid #000; padding-bottom: 1mm; }
img { width: 42mm; height: 42mm; margin-top: 2mm; }
.cod { font-size: 20pt; font-weight: bold; letter-spacing: 1px; }
.end { width: 100%; font-size: 12pt; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 1mm 0; text-align: center; margin-top: 1mm; }
.info { width: 100%; font-size: 9pt; line-height: 1.35; margin-top: 1mm; }
.info div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style></head><body>${lista.map((e, i) => htmlEtiqueta(e, qrs[i])).join("")}</body></html>`);
  w.document.close();
  w.onload = () => {
    w.focus();
    w.print();
  };
  setTimeout(() => {
    try {
      w.focus();
      w.print();
    } catch {
      /* */
    }
  }, 600);
}

/** Janela aberta após a entrada com as etiquetas 10×10 cm (QR com o número do palete). */
export function EtiquetasPaleteDialog({
  lista,
  onFechar,
}: {
  lista: DadosEtiqueta[];
  onFechar: () => void;
}) {
  const [qrs, setQrs] = useState<string[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    void Promise.all(lista.map((e) => QRCode.toDataURL(e.codigo, { margin: 1, width: 200 }))).then(
      setQrs,
    );
  }, [lista]);
  return (
    <Dialog open={lista.length > 0} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Etiquetas dos paletes ({lista.length})</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {lista.map((e, i) => (
            <div
              key={e.codigo}
              className="flex flex-col items-center rounded-lg border border-border p-2 text-center"
            >
              {qrs[i] && <img src={qrs[i]} alt={`QR ${e.codigo}`} className="size-28" />}
              <p className="font-mono text-sm font-bold">{e.codigo}</p>
              <p className="text-xs text-muted-foreground">{e.endereco ?? "—"}</p>
            </div>
          ))}
        </div>
        {erro && <p className="text-sm text-dead">{erro}</p>}
        <button
          type="button"
          onClick={() => imprimirEtiquetas(lista).catch((x: Error) => setErro(x.message))}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          <Printer className="size-4" /> Imprimir etiquetas (10×10 cm)
        </button>
      </DialogContent>
    </Dialog>
  );
}
