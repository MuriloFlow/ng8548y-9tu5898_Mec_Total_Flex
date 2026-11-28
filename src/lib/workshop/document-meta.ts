import type { AuditEvent, DocumentType, OrderItem, ServiceOrder, WorkshopState } from "./types";

export type OrderDocumentMeta = {
  /** Data do primeiro registro operacional (OS / 1º serviço) — não muda ao baixar PDF. */
  firstRegisteredAt: string;
  /** Data da versão atual do documento exibida no PDF. */
  issuedAt: string;
  publicToken: string;
  version: number;
  documentId: string;
};

function listGeneratedDocuments(state: WorkshopState, orderId: string, type: DocumentType) {
  return state.documents.filter(
    (doc) => doc.orderId === orderId && doc.type === type && doc.status === "generated",
  );
}

function earliestTimestamp(values: string[]): string | undefined {
  if (!values.length) return undefined;
  return values.reduce((min, value) => (value < min ? value : min));
}

function orderItemFromAudit(state: WorkshopState, event: AuditEvent): OrderItem | undefined {
  const after = event.after as OrderItem | undefined;
  if (after?.orderId) return after;
  return state.orderItems.find((item) => item.id === event.entityId);
}

function collectOrderRegistrationTimestamps(state: WorkshopState, order: ServiceOrder): string[] {
  const itemTimes = state.orderItems
    .filter((item) => item.orderId === order.id)
    .map((item) => item.createdAt);

  const auditTimes = state.auditEvents
    .filter((event) => {
      if (event.entityType === "order" && event.entityId === order.id && event.action === "created") return true;
      if (event.entityType === "order_item" && event.action === "created") {
        const item = orderItemFromAudit(state, event);
        return item?.orderId === order.id;
      }
      return false;
    })
    .map((event) => event.occurredAt);

  return [order.homologatedAt, order.createdAt, ...itemTimes, ...auditTimes].filter(
    (value): value is string => Boolean(value),
  );
}

/** Data real de homologação: menor data entre abertura, 1º serviço e log — nunca reimpressão de PDF. */
export function resolveOrderHomologationRegisteredAt(state: WorkshopState, order: ServiceOrder): string {
  return earliestTimestamp(collectOrderRegistrationTimestamps(state, order)) ?? order.createdAt;
}

/** Abertura da OS na base (igual à homologação operacional; não usa data de download). */
export function resolveOrderOpenedAt(state: WorkshopState, order: ServiceOrder): string {
  return resolveOrderHomologationRegisteredAt(state, order);
}

export function resolveOrderDocumentMeta(
  state: WorkshopState,
  order: ServiceOrder,
  type: DocumentType,
): OrderDocumentMeta {
  const docs = listGeneratedDocuments(state, order.id, type);
  const homologationAt = resolveOrderHomologationRegisteredAt(state, order);

  if (!docs.length) {
    return {
      firstRegisteredAt: homologationAt,
      issuedAt: homologationAt,
      publicToken: `${order.number.toLowerCase()}-registro`,
      version: 1,
      documentId: order.id,
    };
  }

  const latest = docs.reduce((newest, doc) => (doc.createdAt > newest.createdAt ? doc : newest));

  return {
    firstRegisteredAt: homologationAt,
    issuedAt: latest.createdAt,
    publicToken: latest.publicToken,
    version: latest.version,
    documentId: latest.id,
  };
}

/** @deprecated use resolveOrderHomologationRegisteredAt */
export function resolveOrderFirstHomologationAt(state: WorkshopState, order: ServiceOrder) {
  return resolveOrderHomologationRegisteredAt(state, order);
}