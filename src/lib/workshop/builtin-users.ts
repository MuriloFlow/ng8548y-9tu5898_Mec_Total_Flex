import type { WorkshopState } from "./types";

const GUEST_EMPLOYEE_ID = "00000000-0000-4000-8000-000000000012";
const GUEST_USER_ID = "00000000-0000-4000-8000-000000000022";

/** Garante usuários padrão no snapshot local (login convidado não some após sync). */
export function mergeBuiltinWorkshopUsers(state: WorkshopState): WorkshopState {
  const stamp = state.updatedAt;
  let users = state.users;
  let employees = state.employees;
  let changed = false;

  if (!users.some((user) => user.username === "totalflex1" && user.active)) {
    users = [
      ...users,
      {
        id: GUEST_USER_ID,
        username: "totalflex1",
        displayName: "Acesso Cliente",
        role: "attendant",
        active: true,
        employeeId: GUEST_EMPLOYEE_ID,
        createdAt: stamp,
      },
    ];
    changed = true;
  }

  if (!employees.some((employee) => employee.id === GUEST_EMPLOYEE_ID && employee.active)) {
    employees = [
      ...employees,
      {
        id: GUEST_EMPLOYEE_ID,
        name: "Acesso Cliente",
        role: "attendant",
        active: true,
        createdAt: stamp,
      },
    ];
    changed = true;
  }

  return changed ? { ...state, users, employees } : state;
}