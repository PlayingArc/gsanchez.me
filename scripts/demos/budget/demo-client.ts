// The demo's stand-in for apps/api: the same client the app expects, answered from memory in the
// browser. Starts from the app's own invented household and forgets everything on reload.
import {
  ApiRefusal, applyChanges, emptyState, enterDue, isEmptyChange, newId, sampleBudget, today,
  type Budget, type BudgetState, type BudgetSummary, type ChangeSet, type Client, type Delta,
} from "@mor/core";

type Held = { seq: number; state: BudgetState; createdAt: string };
const held = new Map<string, Held>();

const save = (id: string, changes: ChangeSet) => {
  const b = held.get(id);
  if (!b) throw new ApiRefusal("That budget doesn't exist.");
  b.state = applyChanges(b.state, changes);
  // As the server does: one scheduled for today or earlier is recorded at once.
  const due = changes.scheduled?.length ? enterDue(b.state) : {};
  if (!isEmptyChange(due)) b.state = applyChanges(b.state, due);
  b.seq++;
};
const add = (budget: Budget, changes: ChangeSet) => {
  if (held.has(budget.id)) return;
  held.set(budget.id, { seq: 0, state: emptyState(budget), createdAt: new Date().toISOString() });
  save(budget.id, changes);
};
const all = (id: string): Delta => {
  const b = held.get(id);
  if (!b) throw new ApiRefusal("That budget doesn't exist.");
  const { budget, assignments, ...rows } = b.state;
  const changes = Object.fromEntries(
    Object.entries({ ...rows, assignments }).map(([table, byId]) => [table, Object.values(byId)]),
  ) as ChangeSet;
  return { seq: b.seq, full: true, budget, changes };
};

const household = { id: newId(), name: "Rivera household", currency: "MXN" };
add(household, sampleBudget(household, today()).changes);

export const demoClient: Client = {
  list: async () => [...held.values()].map(({ state, createdAt }): BudgetSummary => ({ ...state.budget, createdAt })),
  create: async (budget, changes) => (add(budget, changes), all(budget.id)),
  remove: async (id) => void held.delete(id),
  pull: async (id) => all(id),
  push: async (id, _since, changes) => (save(id, changes), all(id)),
};
