import "server-only";

import { DOCUMENT_TYPE_LABEL, ORDER_STATUS_LABEL } from "@/lib/workshop/constants";
import { formatCurrency, formatCustomerCpf, formatDateTime, formatPlate } from "@/lib/workshop/format";
import { resolveOrderHomologationRegisteredAt, resolveOrderOpenedAt } from "@/lib/workshop/document-meta";
import { getOrderDocumentItems, getOrderTotals, getVehicle } from "@/lib/workshop/selectors";
import { loadWorkshopStateServer } from "@/lib/workshop/server-snapshot";
import { isValidPublicVerificationToken } from "@/lib/workshop/public-token";
import type { DocumentType } from "@/lib/workshop/types";

export type PublicReceiptVerification = {
  ok: true;
  companyName: string;
  companyPhone: string;
  documentType: DocumentType;
  documentTypeLabel: string;
  orderNumber: string;
  orderStatus: string;
  customerName: string;
  customerCpfMasked: string;
  vehiclePlate: string;
  vehicleModel: string;
  /** Data do primeiro registro homologado (imutável). */
  registeredAt: string;
  /** Data desta versão do comprovante. */
  issuedAt: string;
  orderOpenedAt: string;
  finishedAt?: string;
  documentVersion: number;
  publicToken: string;
  items: { description: string; quantity: number; total: number }[];
  totals: { parts: number; labor: number; grand: number; paid: number; balance: number };
  message: string;
};

export type PublicReceiptNotFound = { ok: false; message: string };

export async function verifyPublicReceipt(token: string): Promise<PublicReceiptVerification | PublicReceiptNotFound> {
  const normalized = decodeURIComponent(token.trim());
  if (!isValidPublicVerificationToken(normalized)) {
    return { ok: false, message: "Código inválido." };
  }

  const state = await loadWorkshopStateServer();
  if (!state) return { ok: false, message: "Serviço de verificação indisponível no momento." };

  const document = state.documents.find(
    (entry) => entry.publicToken === normalized && entry.status === "generated",
  );
  if (!document) {
    return { ok: false, message: "Nenhum registro homologado encontrado para este código." };
  }

  const order = state.orders.find((entry) => entry.id === document.orderId && !entry.deletedAt);
  if (!order) return { ok: false, message: "Ordem de serviço vinculada não encontrada." };

  const customer = state.customers.find((entry) => entry.id === order.customerId && !entry.deletedAt);
  const vehicle = getVehicle(state, order.vehicleId);
  const items = getOrderDocumentItems(state, order.id);
  const totals = getOrderTotals(state, order.id);

  const cpfMasked = customer?.noCpf ? "Sem CPF" : formatCustomerCpf(customer ?? { cpf: "", noCpf: true });

  return {
    ok: true,
    companyName: state.company.tradeName,
    companyPhone: state.company.phone,
    documentType: document.type,
    documentTypeLabel: DOCUMENT_TYPE_LABEL[document.type],
    orderNumber: order.number,
    orderStatus: ORDER_STATUS_LABEL[order.status],
    customerName: customer?.name ?? "Cliente",
    customerCpfMasked: cpfMasked,
    vehiclePlate: formatPlate(vehicle?.plate ?? ""),
    vehicleModel: [vehicle?.brand, vehicle?.model].filter(Boolean).join(" ") || "—",
    registeredAt: resolveOrderHomologationRegisteredAt(state, order),
    issuedAt: document.createdAt,
    orderOpenedAt: resolveOrderOpenedAt(state, order),
    finishedAt: order.finishedAt,
    documentVersion: document.version,
    publicToken: document.publicToken,
    items: items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      total: item.quantity * (item.unitPrice + item.laborPrice) - item.discount,
    })),
    totals: {
      parts: totals.subtotalParts,
      labor: totals.subtotalLabor,
      grand: totals.total,
      paid: totals.paid,
      balance: totals.balance,
    },
    message: `Comprovante autêntico: ${DOCUMENT_TYPE_LABEL[document.type]} ${order.number} homologada em ${formatDateTime(resolveOrderHomologationRegisteredAt(state, order))} pela ${state.company.tradeName}.`,
  };
}