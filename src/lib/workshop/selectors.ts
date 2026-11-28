import type {
  Customer,
  OrderItem,
  OrderTotals,
  Payment,
  ServiceOrder,
  Vehicle,
  WorkshopState,
} from "./types";
import { normalizeCpf, normalizePhone, normalizePlate, formatCustomerCpf, isValidCpf, isLikelyPlate } from "./format";

export function getCustomer(state: WorkshopState, customerId?: string) {
  return state.customers.find((customer) => customer.id === customerId && !customer.deletedAt);
}

export function getVehicle(state: WorkshopState, vehicleId?: string) {
  return state.vehicles.find((vehicle) => vehicle.id === vehicleId && !vehicle.deletedAt);
}

export function getEmployeeName(state: WorkshopState, employeeId?: string) {
  return state.employees.find((employee) => employee.id === employeeId)?.name ?? "Não definido";
}

function normalizeItemDescription(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export function isFinalLaborItem(item: OrderItem) {
  return normalizeItemDescription(item.description) === "mao de obra";
}

export function getOrderItems(state: WorkshopState, orderId: string) {
  return state.orderItems.filter((item) => item.orderId === orderId && !isFinalLaborItem(item));
}

export function getOrderPayments(state: WorkshopState, orderId: string) {
  return state.payments.filter((payment) => payment.orderId === orderId && payment.status === "confirmed");
}

function finalLaborItemTotal(item: OrderItem) {
  return item.quantity * (item.unitPrice + item.laborPrice) - item.discount;
}

export function getFinalLaborAmount(state: WorkshopState, orderId: string) {
  const order = state.orders.find((item) => item.id === orderId);
  const fromField = Math.max(0, order?.finalLaborAmount ?? 0);
  const fromItems = state.orderItems
    .filter((item) => item.orderId === orderId && isFinalLaborItem(item))
    .reduce((total, item) => total + finalLaborItemTotal(item), 0);
  return fromField > 0 ? fromField : fromItems;
}

export function getOrderDocumentItems(state: WorkshopState, orderId: string) {
  return state.orderItems.filter((item) => item.orderId === orderId);
}

export function calculateItemsTotals(items: OrderItem[], payments: Payment[] = [], finalLaborAmount = 0): OrderTotals {
  const subtotalParts = items.reduce((total, item) => total + item.unitPrice * item.quantity, 0);
  const subtotalLabor = items.reduce((total, item) => total + item.laborPrice * item.quantity, 0) + finalLaborAmount;
  const discount = items.reduce((total, item) => total + item.discount, 0);
  const paid = payments.reduce((total, payment) => total + payment.amount, 0);
  const total = Math.max(0, subtotalParts + subtotalLabor - discount);

  return {
    subtotalParts,
    subtotalLabor,
    discount,
    total,
    paid,
    balance: Math.max(0, total - paid),
  };
}

export function getOrderTotals(state: WorkshopState, orderId: string) {
  return calculateItemsTotals(getOrderItems(state, orderId), getOrderPayments(state, orderId), getFinalLaborAmount(state, orderId));
}

export function getOrdersForCustomer(state: WorkshopState, customerId: string) {
  return state.orders
    .filter((order) => order.customerId === customerId && !order.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getOrdersForVehicle(state: WorkshopState, vehicleId: string) {
  return state.orders
    .filter((order) => order.vehicleId === vehicleId && !order.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getVehiclesForCustomer(state: WorkshopState, customerId: string) {
  return state.vehicles
    .filter((vehicle) => vehicle.customerId === customerId && !vehicle.deletedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function findCustomerByCpf(state: WorkshopState, cpf: string) {
  const normalized = normalizeCpf(cpf);
  if (!normalized) return undefined;
  return state.customers.find(
    (customer) => !customer.noCpf && !customer.deletedAt && normalizeCpf(customer.cpf) === normalized,
  );
}

/** Evita cadastro duplicado sem CPF quando nome e telefone batem. */
export function findCustomerByPhoneAndName(state: WorkshopState, phone: string, name: string) {
  const phoneNorm = normalizePhone(phone);
  const nameNorm = name.trim().toLowerCase();
  if (phoneNorm.length < 10 || nameNorm.length < 3) return undefined;

  const matches = state.customers.filter(
    (customer) =>
      !customer.deletedAt &&
      customer.noCpf &&
      normalizePhone(customer.phone) === phoneNorm &&
      customer.name.trim().toLowerCase() === nameNorm,
  );
  if (!matches.length) return undefined;
  if (matches.length === 1) return matches[0];
  return pickCustomerWithLatestOrder(state, matches);
}

export function findVehicleByPlate(state: WorkshopState, plate: string) {
  const normalized = normalizePlate(plate);
  return state.vehicles.find((vehicle) => vehicle.plate === normalized && !vehicle.deletedAt);
}

export function findPlateMemoryByPlate(state: WorkshopState, plate: string) {
  const normalized = normalizePlate(plate);
  return (state.plateMemories ?? []).find((memory) => memory.plate === normalized);
}

function pickCustomerWithLatestOrder(state: WorkshopState, customers: Customer[]) {
  if (!customers.length) return undefined;
  if (customers.length === 1) return customers[0];

  return customers.reduce((best, customer) => {
    const bestOrders = getOrdersForCustomer(state, best.id);
    const customerOrders = getOrdersForCustomer(state, customer.id);
    const bestAt = bestOrders[0]?.updatedAt ?? best.updatedAt;
    const customerAt = customerOrders[0]?.updatedAt ?? customer.updatedAt;
    return customerAt > bestAt ? customer : best;
  });
}

/** Localiza cliente para emissão de nota por CPF, telefone, e-mail ou placa. */
export function findCustomerForFiscalLookup(state: WorkshopState, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const cpf = normalizeCpf(trimmed);
  const phone = normalizePhone(trimmed);
  const plate = normalizePlate(trimmed);
  const emailQuery = trimmed.toLowerCase();

  if (cpf.length === 11 && isValidCpf(cpf)) {
    const byCpf = findCustomerByCpf(state, cpf);
    if (byCpf) return byCpf;
  }

  if (plate.length === 7 && isLikelyPlate(plate)) {
    const vehicle = findVehicleByPlate(state, plate);
    if (vehicle) {
      const customer = getCustomer(state, vehicle.customerId);
      if (customer) return customer;
    }
  }

  if (phone.length >= 10) {
    const matches = state.customers.filter((customer) => !customer.deletedAt && customer.phone.includes(phone));
    const picked = pickCustomerWithLatestOrder(state, matches);
    if (picked) return picked;
  }

  if (emailQuery.includes("@")) {
    const matches = state.customers.filter(
      (customer) => !customer.deletedAt && Boolean(customer.email?.toLowerCase().includes(emailQuery)),
    );
    const picked = pickCustomerWithLatestOrder(state, matches);
    if (picked) return picked;
  }

  return undefined;
}

export function nextOrderNumber(state: WorkshopState) {
  const year = new Date().getFullYear();
  const sequence = state.orders.reduce((current, order) => {
    const match = order.number.match(/OS-\d{4}-(\d+)/);
    return match ? Math.max(current, Number(match[1])) : current;
  }, 0);
  return `OS-${year}-${String(sequence + 1).padStart(4, "0")}`;
}

export type GlobalSearchResult =
  | { type: "customer"; label: string; detail: string; customer: Customer }
  | { type: "vehicle"; label: string; detail: string; vehicle: Vehicle; customer?: Customer }
  | {
      type: "order";
      label: string;
      detail: string;
      order: ServiceOrder;
      customer?: Customer;
      vehicle?: Vehicle;
    };

export function globalSearch(state: WorkshopState, query: string): GlobalSearchResult[] {
  const text = query.trim().toLowerCase();
  const cpf = normalizeCpf(query);
  const phone = normalizePhone(query);
  const plate = normalizePlate(query);
  if (!text && !cpf && !phone && !plate) return [];

  const customerResults = state.customers
    .filter((customer) => {
      const name = customer.name.toLowerCase();
      return (
        !customer.deletedAt &&
        (name.includes(text) ||
          (!customer.noCpf && cpf && customer.cpf.includes(cpf)) ||
          customer.phone.includes(phone) ||
          Boolean(customer.email?.toLowerCase().includes(text)))
      );
    })
    .map<GlobalSearchResult>((customer) => ({
      type: "customer",
      label: customer.name,
      detail: `${formatCustomerCpf(customer)} · ${customer.phone}`,
      customer,
    }));

  const vehicleResults = state.vehicles
    .filter((vehicle) => {
      const search = `${vehicle.brand} ${vehicle.model} ${vehicle.version ?? ""} ${vehicle.color ?? ""}`.toLowerCase();
      return !vehicle.deletedAt && (vehicle.plate.includes(plate) || search.includes(text));
    })
    .map<GlobalSearchResult>((vehicle) => ({
      type: "vehicle",
      label: `${vehicle.brand} ${vehicle.model}`,
      detail: `${vehicle.plate} · ${vehicle.year ?? "Ano não informado"}`,
      vehicle,
      customer: getCustomer(state, vehicle.customerId),
    }));

  const orderResults = state.orders
    .filter((order) => {
      const vehicle = getVehicle(state, order.vehicleId);
      return (
        !order.deletedAt &&
        (order.number.toLowerCase().includes(text) ||
          Boolean(vehicle?.plate.includes(plate)) ||
          Boolean(order.diagnosis?.toLowerCase().includes(text)))
      );
    })
    .map<GlobalSearchResult>((order) => ({
      type: "order",
      label: order.number,
      detail: `${order.status} · ${order.paymentStatus}`,
      order,
      customer: getCustomer(state, order.customerId),
      vehicle: getVehicle(state, order.vehicleId),
    }));

  return [...customerResults, ...vehicleResults, ...orderResults].slice(0, 12);
}
