import type { WorkshopState, Customer } from "./types";

function normalizeCustomer(customer: Customer): Customer {
  const noCpf = customer.noCpf ?? !customer.cpf;
  return {
    ...customer,
    noCpf,
    cpf: noCpf ? "" : customer.cpf,
  };
}

/** Garante campos novos em snapshots antigos sem quebrar o carregamento. */
export function normalizeWorkshopState(state: WorkshopState): WorkshopState {
  return {
    ...state,
    plateMemories: state.plateMemories ?? [],
    customers: state.customers.map(normalizeCustomer),
  };
}
