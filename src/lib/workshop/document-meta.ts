import type { DocumentType, ServiceOrder, WorkshopState } from "./types";

export type OrderDocumentMeta = {
  /** Data do primeiro registro homologado (não muda em reimpressões). */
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

export function resolveOrderDocumentMeta(
  state: WorkshopState,
  order: ServiceOrder,
  type: DocumentType,
): OrderDocumentMeta {
  const docs = listGeneratedDocuments(state, order.id, type);

  const fallback = order.finishedAt ?? order.createdAt;

  if (!docs.length) {
    return {
      firstRegisteredAt: fallback,
      issuedAt: fallback,
      publicToken: `${order.number.toLowerCase()}-registro`,
      version: 1,
      documentId: order.id,
    };
  }

  const first = docs.reduce((oldest, doc) => (doc.createdAt < oldest.createdAt ? doc : oldest));
  const latest = docs.reduce((newest, doc) => (doc.createdAt > newest.createdAt ? doc : newest));

  return {
    firstRegisteredAt: first.createdAt,
    issuedAt: latest.createdAt,
    publicToken: latest.publicToken,
    version: latest.version,
    documentId: latest.id,
  };
}

/** Primeira homologação de qualquer documento desta OS (todas as versões). */
export function resolveOrderFirstHomologationAt(state: WorkshopState, order: ServiceOrder) {
  const docs = state.documents.filter((doc) => doc.orderId === order.id && doc.status === "generated");
  if (!docs.length) return order.finishedAt ?? order.createdAt;
  return docs.reduce((oldest, doc) => (doc.createdAt < oldest ? doc.createdAt : oldest), docs[0].createdAt);
}