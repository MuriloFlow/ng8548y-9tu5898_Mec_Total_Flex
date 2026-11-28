import { normalizeCpf } from "./format";
import { getOrdersForCustomer } from "./selectors";
import type { Customer, WorkshopState } from "./types";

function pickCanonicalCustomer(state: WorkshopState, left: Customer, right: Customer): Customer {
  const leftOrders = getOrdersForCustomer(state, left.id).length;
  const rightOrders = getOrdersForCustomer(state, right.id).length;
  if (leftOrders !== rightOrders) return leftOrders > rightOrders ? left : right;
  return left.createdAt <= right.createdAt ? left : right;
}

/** Une clientes com o mesmo CPF e normaliza dígitos (corrige duplicatas antigas). */
export function dedupeCustomersByCpf(state: WorkshopState): WorkshopState {
  const customers = state.customers.map((customer) => ({
    ...customer,
    cpf: customer.noCpf ? "" : normalizeCpf(customer.cpf),
  }));

  const groups = new Map<string, Customer[]>();
  for (const customer of customers) {
    if (customer.deletedAt || customer.noCpf || customer.cpf.length !== 11) continue;
    const bucket = groups.get(customer.cpf) ?? [];
    bucket.push(customer);
    groups.set(customer.cpf, bucket);
  }

  const reassignFrom = new Map<string, string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    let keeper = group[0];
    for (let index = 1; index < group.length; index += 1) {
      keeper = pickCanonicalCustomer(state, keeper, group[index]);
    }
    for (const entry of group) {
      if (entry.id !== keeper.id) reassignFrom.set(entry.id, keeper.id);
    }
  }

  if (!reassignFrom.size) {
    return { ...state, customers };
  }

  const now = new Date().toISOString();
  const vehicles = state.vehicles.map((vehicle) => {
    const target = reassignFrom.get(vehicle.customerId);
    return target ? { ...vehicle, customerId: target, updatedAt: now } : vehicle;
  });
  const orders = state.orders.map((order) => {
    const target = reassignFrom.get(order.customerId);
    return target ? { ...order, customerId: target, updatedAt: now } : order;
  });
  const mergedCustomers = customers.map((customer) => {
    if (!reassignFrom.has(customer.id)) return customer;
    return { ...customer, deletedAt: now, updatedAt: now };
  });

  return { ...state, customers: mergedCustomers, vehicles, orders };
}