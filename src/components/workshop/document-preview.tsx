"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Download, FileText, Printer, QrCode, Share2 } from "lucide-react";
import { jsPDF } from "jspdf";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DOCUMENT_TYPE_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/workshop/constants";
import {
  formatCustomerCpf,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPhone,
  formatPlate,
  newId,
} from "@/lib/workshop/format";
import { loadLogoPngDataUrl, useLogoPngDataUrl } from "@/lib/workshop/logo-raster";
import {
  getCustomer,
  getEmployeeName,
  getOrderDocumentItems,
  getOrderItems,
  getOrderPayments,
  getOrderTotals,
  getVehicle,
} from "@/lib/workshop/selectors";
import { useWorkshop } from "@/lib/workshop/store";
import type { Customer, DocumentType, OrderItem, Payment, ServiceOrder, WorkshopState } from "@/lib/workshop/types";

type DocumentPreviewProps = {
  orderId: string;
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_L = 10;
const MARGIN_R = 10;
const MARGIN_TOP = 8;
const MARGIN_BOTTOM = 12;
const CONTENT_BOTTOM = PAGE_H - MARGIN_BOTTOM;

function itemTotal(item: OrderItem) {
  return item.quantity * (item.unitPrice + item.laborPrice) - item.discount;
}

/** jsPDF throws on malformed raster data; a missing image must not block the PDF. */
function addRasterImage(
  pdf: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  if (!dataUrl?.startsWith("data:image/png") && !dataUrl?.startsWith("data:image/jpeg")) return false;
  try {
    pdf.addImage(dataUrl, dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG", x, y, width, height);
    return true;
  } catch {
    return false;
  }
}

export async function resolveDocumentLogoDataUrl(logoDataUrl?: string) {
  if (logoDataUrl?.startsWith("data:image/")) return logoDataUrl;
  return loadLogoPngDataUrl();
}

type ItemRowLayout = { item: OrderItem; height: number; descLines: string[] };

function measureItemRows(pdf: jsPDF, items: OrderItem[]): ItemRowLayout[] {
  const descWidth = 118;
  return items.map((item) => {
    const lines = pdf.splitTextToSize(item.description || "—", descWidth);
    const height = Math.max(10, 5 + lines.length * 4.2);
    return { item, height, descLines: lines };
  });
}

function drawDocumentHeader(
  pdf: jsPDF,
  state: WorkshopState,
  order: ServiceOrder,
  type: DocumentType,
  customer: Customer | undefined,
  vehicle: ReturnType<typeof getVehicle>,
  logoDataUrl: string | undefined,
  compact: boolean,
) {
  if (!compact) {
    pdf.setLineWidth(0.35);
    pdf.roundedRect(MARGIN_L, MARGIN_TOP, 190, 42, 2, 2);
    pdf.setFont("helvetica", "bold");
    const hasLogo = addRasterImage(pdf, logoDataUrl, MARGIN_L + 4, MARGIN_TOP + 2, 68, 32);
    if (!hasLogo) {
      pdf.setFontSize(10);
      pdf.setFont("helvetica", "normal");
      pdf.text(state.company.tradeName.toUpperCase(), MARGIN_L + 4, MARGIN_TOP + 16);
    }
    pdf.setFontSize(12);
    pdf.setFont("helvetica", "bold");
    pdf.text("MECÂNICA EM GERAL", 125, MARGIN_TOP + 10);
    pdf.text("INJEÇÃO ELETRÔNICA", 125, MARGIN_TOP + 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(`Tel.: ${formatPhone(state.company.phone)}`, 125, MARGIN_TOP + 27);
    pdf.text(state.company.address, 125, MARGIN_TOP + 34, { maxWidth: 68 });

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(`${DOCUMENT_TYPE_LABEL[type]} · ${order.number}`, MARGIN_L, 52);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text(`Cliente: ${customer?.name ?? ""}`, MARGIN_L, 60);
    pdf.text(`CPF: ${formatCustomerCpf(customer ?? { cpf: "", noCpf: true })}`, 80, 60);
    pdf.text(`Tel.: ${formatPhone(customer?.phone ?? "")}`, 130, 60);
    pdf.text(`Emissão: ${formatDate(order.createdAt)}`, MARGIN_L, 67);
    pdf.text(`Endereço: ${customer?.address ?? ""}`, MARGIN_L, 75);
    pdf.text(`Bairro: ${customer?.district ?? ""}`, 110, 75);
    pdf.text(`Placa: ${formatPlate(vehicle?.plate ?? "")}`, 165, 75);
    pdf.text(`Veículo: ${vehicle?.model ?? ""}`, MARGIN_L, 83);
    pdf.text(`Ano: ${vehicle?.year ?? ""}`, 80, 83);
    pdf.text(`Cor: ${vehicle?.color ?? ""}`, 120, 83);
    return 88;
  }

  pdf.setDrawColor(200, 200, 200);
  pdf.setLineWidth(0.25);
  pdf.line(MARGIN_L, MARGIN_TOP + 14, PAGE_W - MARGIN_R, MARGIN_TOP + 14);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(`${DOCUMENT_TYPE_LABEL[type]} · ${order.number}`, MARGIN_L, MARGIN_TOP + 10);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(
    `${customer?.name ?? ""} · ${formatPlate(vehicle?.plate ?? "")} · ${vehicle?.model ?? ""}`,
    MARGIN_L,
    MARGIN_TOP + 22,
    { maxWidth: 140 },
  );
  return MARGIN_TOP + 28;
}

function drawTableHeader(pdf: jsPDF, y: number) {
  pdf.setFillColor(24, 24, 27);
  pdf.rect(MARGIN_L, y, 190, 9, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text("Quant.", MARGIN_L + 3, y + 6);
  pdf.text("Descrição", 42, y + 6);
  pdf.text("TOTAL R$", 168, y + 6);
  pdf.setTextColor(0, 0, 0);
  pdf.setFont("helvetica", "normal");
}

function drawItemRow(pdf: jsPDF, row: ItemRowLayout, y: number) {
  const { item, height, descLines } = row;
  pdf.setDrawColor(0, 0, 0);
  pdf.rect(MARGIN_L, y, 190, height);
  pdf.line(32, y, 32, y + height);
  pdf.line(160, y, 160, y + height);
  pdf.setFontSize(10);
  pdf.text(String(item.quantity), MARGIN_L + 4, y + Math.min(7, height - 3));
  const lineTotal = item.quantity * (item.unitPrice + item.laborPrice) - item.discount;
  pdf.text(formatCurrency(lineTotal).replace("R$", "").trim(), 164, y + Math.min(7, height - 3));
  let textY = y + 5;
  for (const line of descLines) {
    pdf.text(line, 36, textY);
    textY += 4.2;
  }
}

function estimateFooterHeight(notes: string, hasPayment: boolean, type: DocumentType) {
  const noteLines = Math.min(8, Math.ceil(notes.length / 48) || 1);
  let h = 42 + noteLines * 3.5 + 30;
  if (hasPayment) h += 6;
  h += 28;
  if (type === "fiscal_receipt") h += 6;
  return h;
}

function drawFooterBlock(
  pdf: jsPDF,
  y: number,
  order: ServiceOrder,
  totals: ReturnType<typeof getOrderTotals>,
  payments: Payment[],
  type: DocumentType,
  notes: string,
) {
  const obsH = Math.max(36, 12 + Math.min(8, pdf.splitTextToSize(notes || "—", 118).length) * 3.8);
  const blockH = Math.max(obsH, 30);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text("Observação", MARGIN_L, y + 8);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(notes || "—", MARGIN_L, y + 15, { maxWidth: 118 });

  const totalsX = 132;
  const totalsH = 30;
  pdf.rect(totalsX, y, 68, totalsH);
  pdf.line(totalsX, y + 10, 200, y + 10);
  pdf.line(totalsX, y + 20, 200, y + 20);
  pdf.line(166, y, 166, y + totalsH);
  pdf.setFontSize(10);
  pdf.setFont("helvetica", "bold");
  pdf.text("Total Peças", totalsX + 3, y + 7);
  pdf.text("Total M.O.", totalsX + 3, y + 17);
  pdf.text("Total Geral", totalsX + 3, y + 27);
  pdf.setFont("helvetica", "normal");
  pdf.text(formatCurrency(totals.subtotalParts).replace("R$", "").trim(), 170, y + 7);
  pdf.text(formatCurrency(totals.subtotalLabor).replace("R$", "").trim(), 170, y + 17);
  pdf.text(formatCurrency(totals.total).replace("R$", "").trim(), 170, y + 27);

  const payInfoY = y + Math.max(blockH, totalsH) + 6;
  pdf.setFontSize(8);
  pdf.text(
    `Pagamento: ${PAYMENT_STATUS_LABEL[order.paymentStatus]} · Pago ${formatCurrency(totals.paid)} · Saldo ${formatCurrency(totals.balance)}`,
    MARGIN_L,
    payInfoY,
  );
  let sigY = payInfoY + 9;
  if (payments[0]) {
    pdf.text(
      `Último pgto: ${PAYMENT_METHOD_LABEL[payments[0].method]} em ${formatDateTime(payments[0].paidAt)}`,
      MARGIN_L,
      payInfoY + 5,
    );
    sigY = payInfoY + 14;
  }

  pdf.setFontSize(9);
  pdf.text("Assinatura do cliente:", MARGIN_L, sigY);
  pdf.line(MARGIN_L, sigY + 14, 90, sigY + 14);
  pdf.text("Assinatura do mecânico:", 110, sigY);
  pdf.line(110, sigY + 14, 200, sigY + 14);
  addRasterImage(pdf, order.customerSignatureDataUrl, MARGIN_L, sigY + 1, 80, 12);
  addRasterImage(pdf, order.mechanicSignatureDataUrl, 110, sigY + 1, 80, 12);

  if (type === "fiscal_receipt") {
    pdf.setTextColor(180, 83, 9);
    pdf.setFontSize(7);
    pdf.text("Comprovante interno. NF-e/NFS-e válida exige provedor fiscal autorizado.", MARGIN_L, sigY + 20);
    pdf.setTextColor(0, 0, 0);
  }

  return sigY + (type === "fiscal_receipt" ? 24 : 18);
}

function drawPageNumber(pdf: jsPDF, page: number, total: number) {
  pdf.setFontSize(8);
  pdf.setTextColor(120, 120, 120);
  pdf.text(`Página ${page} de ${total}`, PAGE_W - MARGIN_R, CONTENT_BOTTOM, { align: "right" });
  pdf.setTextColor(0, 0, 0);
}

function paginateItemRows(itemRows: ItemRowLayout[]): { rows: ItemRowLayout[]; compact: boolean }[] {
  if (!itemRows.length) return [{ rows: [], compact: false }];

  const chunks: { rows: ItemRowLayout[]; compact: boolean }[] = [];
  let current: ItemRowLayout[] = [];
  let pageIndex = 0;
  let y = 88 + 9;

  const flush = () => {
    chunks.push({ rows: current, compact: pageIndex > 0 });
    current = [];
    pageIndex += 1;
    y = MARGIN_TOP + 28 + 9;
  };

  for (const row of itemRows) {
    if (y + row.height > CONTENT_BOTTOM && current.length > 0) flush();
    current.push(row);
    y += row.height;
  }

  chunks.push({ rows: current, compact: pageIndex > 0 });
  return chunks;
}

function lastChunkEndY(chunk: { rows: ItemRowLayout[]; compact: boolean }) {
  let y = (chunk.compact ? MARGIN_TOP + 28 : 88) + 9;
  for (const row of chunk.rows) y += row.height;
  return y;
}

export function buildDocumentPdf(state: WorkshopState, order: ServiceOrder, type: DocumentType, logoDataUrl?: string) {
  const customer = getCustomer(state, order.customerId);
  const vehicle = getVehicle(state, order.vehicleId);
  const items = getOrderDocumentItems(state, order.id);
  const payments = getOrderPayments(state, order.id);
  const totals = getOrderTotals(state, order.id);
  const notes = order.customerNotes || order.diagnosis || "";

  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  pdf.setProperties({
    title: `${DOCUMENT_TYPE_LABEL[type]} ${order.number}`,
    subject: state.company.tradeName,
    creator: "Total Flex OS",
  });

  const itemRows = measureItemRows(pdf, items);
  const footerH = estimateFooterHeight(notes, Boolean(payments[0]), type);
  const chunks = paginateItemRows(itemRows);
  const lastChunk = chunks[chunks.length - 1];
  const needsFooterPage = lastChunkEndY(lastChunk) + footerH + 4 > CONTENT_BOTTOM;
  const pageCount = chunks.length + (needsFooterPage ? 1 : 0);

  chunks.forEach((chunk, index) => {
    if (index > 0) pdf.addPage();
    const headerEnd = drawDocumentHeader(pdf, state, order, type, customer, vehicle, logoDataUrl, chunk.compact);
    let y = headerEnd + 9;
    drawTableHeader(pdf, y);
    y += 9;
    for (const row of chunk.rows) {
      drawItemRow(pdf, row, y);
      y += row.height;
    }

    const isLastChunk = index === chunks.length - 1;
    if (isLastChunk && !needsFooterPage) {
      drawFooterBlock(pdf, y + 4, order, totals, payments, type, notes);
    }

    drawPageNumber(pdf, index + 1, pageCount);
  });

  if (needsFooterPage) {
    pdf.addPage();
    drawDocumentHeader(pdf, state, order, type, customer, vehicle, logoDataUrl, true);
    drawFooterBlock(pdf, MARGIN_TOP + 36, order, totals, payments, type, notes);
    drawPageNumber(pdf, pageCount, pageCount);
  }

  return pdf;
}

export function DocumentPreview({ orderId }: DocumentPreviewProps) {
  const { state, generateDocument } = useWorkshop();
  const [type, setType] = useState<DocumentType>("service_order");
  const logoDataUrl = useLogoPngDataUrl();

  const order = state?.orders.find((item) => item.id === orderId);
  const payload = useMemo(() => {
    if (!state || !order) return null;
    const customer = getCustomer(state, order.customerId);
    const vehicle = getVehicle(state, order.vehicleId);
    const items = getOrderItems(state, order.id);
    const totals = getOrderTotals(state, order.id);
    const documents = state.documents.filter((document) => document.orderId === order.id && document.status === "generated");
    return { customer, vehicle, items, totals, documents };
  }, [order, state]);

  if (!state || !order || !payload) return null;

  const currentState = state;
  const currentOrder = order;
  const latestDocument = payload.documents[0];
  const token = latestDocument?.publicToken ?? `${currentOrder.number.toLowerCase()}-preview`;
  const publicUrl = `https://totalflex.local/docs/${token}`;

  function createRecord() {
    try {
      generateDocument(currentOrder.id, type, newId("document_op"));
      toast.success("Documento registrado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o documento.");
    }
  }

  async function downloadPdf(mode: "download" | "print" | "share") {
    const logo = await resolveDocumentLogoDataUrl(logoDataUrl);
    const pdf = buildDocumentPdf(currentState, currentOrder, type, logo);
    const fileName = `${currentOrder.number}-${type}.pdf`;

    if (mode === "download") {
      pdf.save(fileName);
      return;
    }

    const blob = pdf.output("blob");
    const url = URL.createObjectURL(blob);

    if (mode === "print") {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    const file = new File([blob], fileName, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) {
      void navigator.share({ title: fileName, files: [file] });
    } else {
      pdf.save(fileName);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["service_order", "quote", "receipt", "fiscal_receipt"] as DocumentType[]).map((option) => (
          <Button key={option} type="button" size="sm" variant={type === option ? "default" : "outline"} onClick={() => setType(option)}>
            {DOCUMENT_TYPE_LABEL[option]}
          </Button>
        ))}
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-3 shadow-sm">
        <div className="rounded-lg border-2 border-zinc-950 bg-white p-3 text-zinc-950">
          <div className="grid grid-cols-[1fr_auto] gap-3 border-b-2 border-zinc-950 pb-3">
            <div>
              <Image
                src="/assets/logo.png"
                alt="Auto Mecânica Total Flex"
                width={220}
                height={110}
                className="h-16 w-auto max-w-[220px] object-contain"
              />
            </div>
            <div className="text-right text-xs font-semibold leading-5">
              <p>MECÂNICA EM GERAL</p>
              <p>INJEÇÃO ELETRÔNICA</p>
              <p className="mt-2 font-normal">{formatPhone(state.company.phone)}</p>
              <p className="max-w-36 font-normal">{state.company.address}</p>
            </div>
          </div>

          <div className="space-y-1 border-b-2 border-zinc-950 py-3 text-sm">
            <div className="flex justify-between gap-2">
              <span>Data de Emissão: {formatDate(order.createdAt)}</span>
              <strong>{order.number}</strong>
            </div>
            <p>Cliente: {payload.customer?.name}</p>
            <p>Endereço: {payload.customer?.address || "Não informado"}</p>
            <div className="grid grid-cols-2 gap-2">
              <span>Bairro: {payload.customer?.district || "-"}</span>
              <span>Tel.: {formatPhone(payload.customer?.phone ?? "")}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <span className="col-span-1">Veículo: {payload.vehicle?.model}</span>
              <span>Ano: {payload.vehicle?.year}</span>
              <span>Cor: {payload.vehicle?.color}</span>
              <span>Placa: {formatPlate(payload.vehicle?.plate ?? "")}</span>
            </div>
          </div>

          <div className="overflow-hidden border-x-2 border-b-2 border-zinc-950 text-xs">
            <div className="grid grid-cols-[56px_1fr_88px] bg-zinc-950 py-2 font-bold text-white">
              <span className="px-2">Quant.</span>
              <span className="border-l border-white/40 px-2">Descrição</span>
              <span className="border-l border-white/40 px-2 text-right">TOTAL R$</span>
            </div>
            {payload.items.map((item) => (
              <div key={item.id} className="grid min-h-9 grid-cols-[56px_1fr_88px] border-t border-zinc-300">
                <span className="px-2 py-2">{item.quantity}</span>
                <span className="border-l border-zinc-300 px-2 py-2">{item.description}</span>
                <span className="border-l border-zinc-300 px-2 py-2 text-right">{formatCurrency(itemTotal(item))}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[1fr_136px] gap-3 pt-3">
            <div>
              <p className="text-sm font-bold">Observação</p>
              <p className="mt-2 min-h-16 text-xs leading-5">{order.customerNotes || order.diagnosis || "Sem observações públicas."}</p>
            </div>
            <div className="overflow-hidden rounded border border-zinc-950 text-xs">
              <div className="grid grid-cols-2 border-b border-zinc-950">
                <strong className="px-2 py-2">Total Peças</strong>
                <span className="border-l border-zinc-950 px-2 py-2 text-right">{formatCurrency(payload.totals.subtotalParts)}</span>
              </div>
              <div className="grid grid-cols-2 border-b border-zinc-950">
                <strong className="px-2 py-2">Total M.O.</strong>
                <span className="border-l border-zinc-950 px-2 py-2 text-right">{formatCurrency(payload.totals.subtotalLabor)}</span>
              </div>
              <div className="grid grid-cols-2">
                <strong className="px-2 py-2">Total Geral</strong>
                <span className="border-l border-zinc-950 px-2 py-2 text-right font-bold">{formatCurrency(payload.totals.total)}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3 border-t border-zinc-200 pt-3">
            <div className="space-y-1 text-xs text-zinc-600">
              <p>Responsável: {getEmployeeName(state, order.mechanicId)}</p>
              <p>
                Pago {formatCurrency(payload.totals.paid)} · Saldo {formatCurrency(payload.totals.balance)}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {order.customerSignatureDataUrl ? (
                  <Image
                    src={order.customerSignatureDataUrl}
                    alt="Assinatura do cliente"
                    width={240}
                    height={80}
                    unoptimized
                    className="h-12 w-36 rounded border border-zinc-200 bg-white object-contain"
                  />
                ) : null}
                {order.mechanicSignatureDataUrl ? (
                  <Image
                    src={order.mechanicSignatureDataUrl}
                    alt="Assinatura do mecânico"
                    width={240}
                    height={80}
                    unoptimized
                    className="h-12 w-36 rounded border border-zinc-200 bg-white object-contain"
                  />
                ) : null}
              </div>
              {type === "fiscal_receipt" ? (
                <p className="font-semibold text-amber-700">NF-e/NFS-e válida depende de provedor fiscal autorizado.</p>
              ) : null}
            </div>
            <div className="grid place-items-center gap-1">
              <QRCodeCanvas value={publicUrl} size={62} />
              <span className="flex items-center gap-1 text-[10px] text-zinc-500">
                <QrCode className="size-3" /> consulta
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button type="button" variant="secondary" onClick={createRecord}>
          <FileText /> Registrar
        </Button>
        <Button type="button" variant="outline" onClick={() => downloadPdf("download")}>
          <Download /> Baixar
        </Button>
        <Button type="button" variant="outline" onClick={() => downloadPdf("print")}>
          <Printer /> Imprimir
        </Button>
        <Button type="button" variant="outline" onClick={() => downloadPdf("share")}>
          <Share2 /> Compartilhar
        </Button>
      </div>
    </div>
  );
}