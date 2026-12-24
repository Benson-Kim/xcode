import { useState } from "react";

import type {
  ExpenseCategory,
  ExpenseItem,
  ExpenseMainCategory,
} from "../../lib/types";
import { Button, SelectInput, TextInput } from "../ui";

export type CatalogTab = "mains" | "cats" | "items";
export type ItemRow = { item: ExpenseItem; category: ExpenseCategory };

type Filters = {
  search: string;
  category: string;
  status: "all" | "use" | "stopped";
  main: string;
};

const ALL = "all";
const NO_MAIN = "none";
const NO_MAIN_LABEL = "No main category";
const EVERYTHING: Filters = {
  search: "",
  category: ALL,
  status: ALL,
  main: ALL,
};

const byName = (left: { name: string }, right: { name: string }) =>
  left.name.localeCompare(right.name);

function matches(search: string, words: (string | null)[]) {
  const text = words.join(" ").toLowerCase();
  return search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

// The search and filters of the three Expense items lists. They are kept while moving between the lists and only
// choose the rows shown; the counts on the cards stay whole.
export function useCatalogFilters(
  mainName: (category: ExpenseCategory) => string | null,
) {
  const [filters, setFilters] = useState(EVERYTHING);
  const { search } = filters;
  const mainWord = (category: ExpenseCategory) =>
    mainName(category) ?? "Not set";
  return {
    filters,
    set: (changes: Partial<Filters>) =>
      setFilters((now) => ({ ...now, ...changes })),
    clear: () => setFilters(EVERYTHING),
    items: (rows: ItemRow[]) =>
      rows.filter(
        ({ item, category }) =>
          (filters.category === ALL || category.id === filters.category) &&
          (filters.status === ALL ||
            item.active === (filters.status === "use")) &&
          matches(search, [
            item.name,
            category.name,
            mainWord(category),
            item.active ? "in use" : "stopped",
          ]),
      ),
    categories: (rows: ExpenseCategory[]) =>
      rows.filter(
        (category) =>
          (filters.main === ALL ||
            (category.mainCategoryId ?? NO_MAIN) === filters.main) &&
          matches(search, [
            category.name,
            mainWord(category),
            ...category.items.map((item) => item.name),
          ]),
      ),
    mains: (rows: ExpenseMainCategory[], categories: ExpenseCategory[]) =>
      rows.filter((main) =>
        matches(search, [
          main.name,
          ...categories
            .filter((category) => category.mainCategoryId === main.id)
            .map((category) => category.name),
        ]),
      ),
  };
}

export type CatalogFilters = ReturnType<typeof useCatalogFilters>;

export function CatalogFilterBar({
  tab,
  mains,
  categories,
  catalog,
}: {
  tab: CatalogTab;
  mains: ExpenseMainCategory[];
  categories: ExpenseCategory[];
  catalog: CatalogFilters;
}) {
  const { filters, set, clear } = catalog;
  const on =
    filters.search.trim() !== "" ||
    (tab === "items" && (filters.category !== ALL || filters.status !== ALL)) ||
    (tab === "cats" && filters.main !== ALL);
  const groups = [
    ...[...mains].sort(byName).map(({ id, name }) => ({ id, name })),
    { id: null, name: NO_MAIN_LABEL },
  ]
    .map((group) => ({
      ...group,
      categories: categories.filter(
        (category) => (category.mainCategoryId ?? null) === group.id,
      ),
    }))
    .filter((group) => group.categories.length);
  return (
    <div className="bar">
      <TextInput
        type="search"
        className="srch"
        aria-label="Search this list"
        placeholder="Search"
        value={filters.search}
        onChange={(event) => set({ search: event.target.value })}
      />
      {tab === "items" && (
        <>
          <SelectInput
            aria-label="Category"
            value={filters.category}
            onChange={(event) => set({ category: event.target.value })}
          >
            <option value={ALL}>All categories</option>
            {groups.map((group) => (
              <optgroup key={group.id ?? NO_MAIN} label={group.name}>
                {group.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </SelectInput>
          <SelectInput
            aria-label="Status"
            value={filters.status}
            onChange={(event) =>
              set({ status: event.target.value as Filters["status"] })
            }
          >
            <option value={ALL}>All statuses</option>
            <option value="use">In use</option>
            <option value="stopped">Stopped</option>
          </SelectInput>
        </>
      )}
      {tab === "cats" && (
        <SelectInput
          aria-label="Main category"
          value={filters.main}
          onChange={(event) => set({ main: event.target.value })}
        >
          <option value={ALL}>All main categories</option>
          {[...mains].sort(byName).map((main) => (
            <option key={main.id} value={main.id}>
              {main.name}
            </option>
          ))}
          <option value={NO_MAIN}>{NO_MAIN_LABEL}</option>
        </SelectInput>
      )}
      {on && (
        <Button tone="outline" size="sm" onClick={clear}>
          Clear
        </Button>
      )}
    </div>
  );
}
