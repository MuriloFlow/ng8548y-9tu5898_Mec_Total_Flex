import { resolveOrderHomologationRegisteredAt } from "./document-meta";
import { mergeBuiltinWorkshopUsers } from "./builtin-users";
import { dedupeCustomersByCpf } from "./customer-dedupe";
import type { WorkshopState, Customer, ServiceOrder } from "./types";

function normalizeCustomer(customer: Customer): Customer {
  const noCpf = customer.noCpf ?? !customer.cpf;
  return {
    ...customer,
    noCpf,
    cpf: noCpf ? "" : customer.cpf,
  };
}

function normalizeOrders(state: WorkshopState): ServiceOrder[] {
  return state.orders.map((order) => {
    const computed = resolveOrderHomologationRegisteredAt(state, order);
    if (order.homologatedAt && order.homologatedAt <= computed) return order;
    return { ...order, homologatedAt: computed };
  });
}

/** Garante campos novos em snapshots antigos sem quebrar o carregamento. */
export function normalizeWorkshopState(state: WorkshopState): WorkshopState {
  const withBasics: WorkshopState = {
    ...state,
    plateMemories: state.plateMemories ?? [],
    customers: state.customers.map(normalizeCustomer),
  };
  const withOrders = { ...withBasics, orders: normalizeOrders(withBasics) };
  return mergeBuiltinWorkshopUsers(dedupeCustomersByCpf(withOrders));
}
