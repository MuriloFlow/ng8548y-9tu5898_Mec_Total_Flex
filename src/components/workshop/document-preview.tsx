"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Download, FileText, Printer, Share2 } from "lucide-react";
import { jsPDF } from "jspdf";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DOCUMENT_TYPE_LABEL, ORDER_STATUS_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/workshop/constants";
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
import { buildPublicVerificationUrl, createVerificationQrDataUrl } from "@/lib/workshop/public-verification";
import {
  getCustomer,
  getEmployeeName,
  getOrderDocumentItems,
  getOrderItems,
  getOrderPayments,
  getOrderTotals,
  getVehicle,
} from "@/lib/workshop/selectors";
import { resolveOrderDocumentMeta, resolveOrderOpenedAt, type OrderDocumentMeta } from "@/lib/workshop/document-meta";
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
/** Faixa verde + grade cliente (1ª página) — manter alinhado com `drawDocumentHeader`. */
const HOMOLOG_BAND_H = 30;
const CUSTOMER_GRID_H = 30;
const FIRST_PAGE_HEADER_END =
  MARGIN_TOP + 40 + 7 + 5 + HOMOLOG_BAND_H + 3 + CUSTOMER_GRID_H + 3;

type DocumentMeta = OrderDocumentMeta;

function resolveResponsibleName(state: WorkshopState, order: ServiceOrder) {
  const mechanic = getEmployeeName(state, order.mechanicId);
  if (mechanic !== "Não definido") return mechanic;
  const advisor = getEmployeeName(state, order.advisorId);
  if (advisor !== "Não definido") return advisor;
  return "Oficina";
}

function labelValue(pdf: jsPDF, label: string, value: string, x: number, y: number, maxW = 52) {
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(82, 82, 91);
  pdf.text(label.toUpperCase(), x, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(24, 24, 27);
  pdf.text(value || "—", x, y + 3.8, { maxWidth: maxW });
}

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

function drawHomologationBand(
  pdf: jsPDF,
  y: number,
  order: ServiceOrder,
  meta: DocumentMeta,
  mechanicName: string,
  docLabel: string,
  orderOpenedAt: string,
  qrDataUrl?: string,
) {
  const bandH = HOMOLOG_BAND_H;
  const qrColW = 40;
  const qrColX = 200 - qrColW - MARGIN_R;
  const textMaxW = qrColX - MARGIN_L - 6;
  const qrSize = 20;
  const qrPadW = 26;
  const qrPadH = 24;
  const qrPadX = qrColX + (qrColW - qrPadW) / 2;
  const qrPadY = y + (bandH - qrPadH) / 2;

  pdf.setFillColor(236, 253, 245);
  pdf.setDrawColor(16, 185, 129);
  pdf.setLineWidth(0.35);
  pdf.roundedRect(MARGIN_L, y, PAGE_W - MARGIN_L - MARGIN_R, bandH, 1.5, 1.5, "FD");
  pdf.setDrawColor(16, 185, 129);
  pdf.setLineWidth(0.25);
  pdf.line(qrColX - 1, y + 1.5, qrColX - 1, y + bandH - 1.5);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(6, 95, 70);
  pdf.text("CERTIFICADO DE REGISTRO DIGITAL", MARGIN_L + 3, y + 5.5);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(39, 39, 42);
  pdf.text(
    `Registro homologado em ${formatDateTime(meta.firstRegisteredAt)} · Status: ${ORDER_STATUS_LABEL[order.status]}`,
    MARGIN_L + 3,
    y + 10,
    { maxWidth: textMaxW },
  );
  const reissue =
    meta.version > 1 && meta.issuedAt !== meta.firstRegisteredAt
      ? ` · Reemissão v${meta.version} em ${formatDateTime(meta.issuedAt)}`
      : "";
  pdf.text(`OS aberta em ${formatDateTime(orderOpenedAt)} · Resp.: ${mechanicName}${reissue}`, MARGIN_L + 3, y + 14.5, {
    maxWidth: textMaxW,
  });
  pdf.setFontSize(6.5);
  pdf.text("Validação somente leitura — não dá acesso ao sistema da oficina.", MARGIN_L + 3, y + 19, { maxWidth: textMaxW });
  pdf.text(`Versão v${meta.version}`, MARGIN_L + 3, y + 23.5, { maxWidth: textMaxW });

  if (qrDataUrl) {
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(16, 185, 129);
    pdf.setLineWidth(0.2);
    pdf.roundedRect(qrPadX, qrPadY, qrPadW, qrPadH, 1.2, 1.2, "FD");
    const qrX = qrPadX + (qrPadW - qrSize) / 2;
    const qrY = qrPadY + (qrPadH - qrSize) / 2;
    addRasterImage(pdf, qrDataUrl, qrX, qrY, qrSize, qrSize);
    pdf.setFontSize(5.5);
    pdf.setTextColor(82, 82, 91);
    pdf.text("Validar", qrColX + qrColW / 2, y + bandH - 2.5, { align: "center" });
  }

  pdf.setTextColor(0, 0, 0);
  return y + bandH;
}

function drawCustomerVehicleGrid(
  pdf: jsPDF,
  y: number,
  customer: Customer | undefined,
  vehicle: ReturnType<typeof getVehicle>,
  orderOpenedAt: string,
) {
  const boxH = CUSTOMER_GRID_H;
  pdf.setDrawColor(212, 212, 216);
  pdf.setLineWidth(0.25);
  pdf.roundedRect(MARGIN_L, y, 190, boxH, 1.5, 1.5);
  pdf.line(MARGIN_L, y + 10, 200, y + 10);
  pdf.line(MARGIN_L, y + 20, 200, y + 20);
  pdf.line(105, y, 105, y + 10);
  pdf.line(148, y, 148, y + 10);
  pdf.line(105, y + 10, 105, y + 20);
  pdf.line(42, y + 20, 42, y + boxH);
  pdf.line(80, y + 20, 80, y + boxH);
  pdf.line(118, y + 20, 118, y + boxH);
  pdf.line(148, y + 20, 148, y + boxH);
  pdf.line(178, y + 20, 178, y + boxH);

  labelValue(pdf, "Cliente", customer?.name ?? "", MARGIN_L + 3, y + 2.5, 95);
  labelValue(pdf, "CPF", formatCustomerCpf(customer ?? { cpf: "", noCpf: true }), 107, y + 2.5, 38);
  labelValue(pdf, "Telefone", formatPhone(customer?.phone ?? ""), 150, y + 2.5, 45);

  labelValue(pdf, "Abertura OS", formatDateTime(orderOpenedAt), MARGIN_L + 3, y + 12.5, 95);
  labelValue(pdf, "Endereço", customer?.address ?? "", 107, y + 12.5, 88);

  labelValue(pdf, "Bairro", customer?.district ?? "", MARGIN_L + 3, y + 22.5, 34);
  labelValue(pdf, "Placa", formatPlate(vehicle?.plate ?? ""), 44, y + 22.5, 32);
  labelValue(pdf, "Veículo", vehicle?.model ?? "", 82, y + 22.5, 32);
  labelValue(pdf, "Ano", vehicle?.year ? String(vehicle.year) : "", 120, y + 22.5, 24);
  labelValue(pdf, "Cor", vehicle?.color ?? "", 150, y + 22.5, 24);

  return y + boxH;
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
  meta: DocumentMeta,
  qrDataUrl?: string,
) {
  if (!compact) {
    const companyBoxH = 40;
    pdf.setLineWidth(0.35);
    pdf.roundedRect(MARGIN_L, MARGIN_TOP, 190, companyBoxH, 2, 2);
    pdf.setFont("helvetica", "bold");
    const hasLogo = addRasterImage(pdf, logoDataUrl, MARGIN_L + 4, MARGIN_TOP + 3, 64, 30);
    if (!hasLogo) {
      pdf.setFontSize(10);
      pdf.setFont("helvetica", "normal");
      pdf.text(state.company.tradeName.toUpperCase(), MARGIN_L + 4, MARGIN_TOP + 18);
    }
    pdf.setFontSize(11);
    pdf.setFont("helvetica", "bold");
    pdf.text("MECÂNICA EM GERAL", 118, MARGIN_TOP + 10);
    pdf.text("INJEÇÃO ELETRÔNICA", 118, MARGIN_TOP + 17);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(`Tel.: ${formatPhone(state.company.phone)}`, 118, MARGIN_TOP + 26);
    pdf.setFontSize(8);
    pdf.text(state.company.address, 118, MARGIN_TOP + 32, { maxWidth: 78 });

    const titleY = MARGIN_TOP + companyBoxH + 7;
    pdf.setDrawColor(24, 24, 27);
    pdf.setLineWidth(0.4);
    pdf.line(MARGIN_L, titleY - 3, 200, titleY - 3);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(24, 24, 27);
    pdf.text(DOCUMENT_TYPE_LABEL[type].toUpperCase(), MARGIN_L, titleY + 1);
    pdf.setFontSize(11);
    pdf.text(order.number, 200, titleY + 1, { align: "right" });

    const mechanicName = resolveResponsibleName(state, order);
    const orderOpenedAt = resolveOrderOpenedAt(state, order);
    const afterCert = drawHomologationBand(
      pdf,
      titleY + 5,
      order,
      meta,
      mechanicName,
      DOCUMENT_TYPE_LABEL[type],
      orderOpenedAt,
      qrDataUrl,
    );
    const gridBottom = drawCustomerVehicleGrid(pdf, afterCert + 3, customer, vehicle, orderOpenedAt);

    return gridBottom + 3;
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
  h += 28 + 10;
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
  meta: DocumentMeta,
  companyName: string,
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

  const legalY = sigY + 18;
  pdf.setFontSize(6.5);
  pdf.setTextColor(82, 82, 91);
  const finishedLine = order.finishedAt ? ` · Conclusão do serviço em ${formatDateTime(order.finishedAt)}` : "";
  pdf.text(
    `Este documento comprova o registro digital da OS no sistema ${companyName}. Homologação original em ${formatDateTime(meta.firstRegisteredAt)}${finishedLine}.`,
    MARGIN_L,
    legalY,
    { maxWidth: 186 },
  );
  pdf.text(
    `Itens e valores acima constituem o registro oficial da ordem de serviço. Código de verificação: ${meta.publicToken} · ID ${meta.documentId.slice(0, 8)}`,
    MARGIN_L,
    legalY + 4,
    { maxWidth: 186 },
  );
  pdf.setTextColor(0, 0, 0);

  if (type === "fiscal_receipt") {
    pdf.setTextColor(180, 83, 9);
    pdf.setFontSize(7);
    pdf.text("Comprovante interno. NF-e/NFS-e válida exige provedor fiscal autorizado.", MARGIN_L, legalY + 9);
    pdf.setTextColor(0, 0, 0);
  }

  return legalY + (type === "fiscal_receipt" ? 14 : 8);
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
  let y = FIRST_PAGE_HEADER_END + 9;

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
  let y = (chunk.compact ? MARGIN_TOP + 28 : FIRST_PAGE_HEADER_END) + 9;
  for (const row of chunk.rows) y += row.height;
  return y;
}

export async function buildDocumentPdf(
  state: WorkshopState,
  order: ServiceOrder,
  type: DocumentType,
  logoDataUrl?: string,
) {
  const customer = getCustomer(state, order.customerId);
  const vehicle = getVehicle(state, order.vehicleId);
  const items = getOrderDocumentItems(state, order.id);
  const payments = getOrderPayments(state, order.id);
  const totals = getOrderTotals(state, order.id);
  const notes = order.customerNotes || order.diagnosis || "";
  const meta = resolveOrderDocumentMeta(state, order, type);
  const logo = await resolveDocumentLogoDataUrl(logoDataUrl);
  const verifyUrl = buildPublicVerificationUrl(meta.publicToken);
  const qrDataUrl = await createVerificationQrDataUrl(verifyUrl);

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
    const headerEnd = drawDocumentHeader(pdf, state, order, type, customer, vehicle, logo, chunk.compact, meta, qrDataUrl);
    let y = headerEnd + 9;
    drawTableHeader(pdf, y);
    y += 9;
    for (const row of chunk.rows) {
      drawItemRow(pdf, row, y);
      y += row.height;
    }

    const isLastChunk = index === chunks.length - 1;
    if (isLastChunk && !needsFooterPage) {
      drawFooterBlock(pdf, y + 4, order, totals, payments, type, notes, meta, state.company.tradeName);
    }

    drawPageNumber(pdf, index + 1, pageCount);
  });

  if (needsFooterPage) {
    pdf.addPage();
    drawDocumentHeader(pdf, state, order, type, customer, vehicle, logo, true, meta, qrDataUrl);
    drawFooterBlock(pdf, MARGIN_TOP + 36, order, totals, payments, type, notes, meta, state.company.tradeName);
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
  const docMeta = useMemo(
    () => resolveOrderDocumentMeta(currentState, currentOrder, type),
    [currentOrder, currentState, type],
  );
  const orderOpenedAt = useMemo(
    () => resolveOrderOpenedAt(currentState, currentOrder),
    [currentOrder, currentState],
  );
  const publicUrl = buildPublicVerificationUrl(docMeta.publicToken);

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
    const pdf = await buildDocumentPdf(currentState, currentOrder, type, logo);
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

          <div className="my-3 flex gap-2 overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] leading-relaxed text-emerald-950">
            <div className="min-w-0 flex-1 px-3 py-2.5">
              <p className="font-bold uppercase tracking-wide text-emerald-800">Certificado de registro digital</p>
              <p className="mt-1">
                Registro homologado em {formatDateTime(docMeta.firstRegisteredAt)} · OS {order.number} · Status{" "}
                {ORDER_STATUS_LABEL[order.status]}
              </p>
              {docMeta.version > 1 && docMeta.issuedAt !== docMeta.firstRegisteredAt ? (
                <p className="mt-0.5 text-emerald-900/80">
                  Reemissão v{docMeta.version} em {formatDateTime(docMeta.issuedAt)}
                </p>
              ) : null}
              <p className="mt-1 text-[10px] text-emerald-800/90">Validação somente leitura — não abre o painel da oficina.</p>
            </div>
            <div className="flex w-[88px] shrink-0 flex-col items-center justify-center border-l border-emerald-200 bg-white px-1.5 py-2">
              <div className="flex size-[52px] items-center justify-center rounded-md border border-emerald-200 bg-white">
                <QRCodeCanvas value={publicUrl} size={48} level="M" includeMargin={false} />
              </div>
              <span className="mt-1 text-[9px] font-medium text-zinc-500">Validar</span>
            </div>
          </div>

          <div className="grid gap-0 overflow-hidden rounded-lg border border-zinc-300 text-xs">
            <div className="grid grid-cols-3 border-b border-zinc-300 bg-zinc-50">
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Cliente</p>
                <p className="font-semibold">{payload.customer?.name}</p>
              </div>
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">CPF</p>
                <p>{formatCustomerCpf(payload.customer ?? { cpf: "", noCpf: true })}</p>
              </div>
              <div className="p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Telefone</p>
                <p>{formatPhone(payload.customer?.phone ?? "")}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 border-b border-zinc-300">
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Abertura OS</p>
                <p>{formatDateTime(orderOpenedAt)}</p>
              </div>
              <div className="p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Endereço</p>
                <p>{payload.customer?.address || "—"}</p>
              </div>
            </div>
            <div className="grid grid-cols-5">
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Bairro</p>
                <p>{payload.customer?.district || "—"}</p>
              </div>
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Placa</p>
                <p className="font-semibold">{formatPlate(payload.vehicle?.plate ?? "")}</p>
              </div>
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Veículo</p>
                <p>{payload.vehicle?.model}</p>
              </div>
              <div className="border-r border-zinc-300 p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Ano</p>
                <p>{payload.vehicle?.year}</p>
              </div>
              <div className="p-2">
                <p className="text-[10px] font-bold uppercase text-zinc-500">Cor</p>
                <p>{payload.vehicle?.color}</p>
              </div>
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
            <div className="overflow-hidden rounded border border-zinc-950 text-xs self-start">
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