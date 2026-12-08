import { Search, X } from "lucide-react";
import type { Post } from "@shared/types";
import { NETWORKS, STATUSES } from "@shared/constants";
import { useApp, type Filters } from "@/store/useApp";
import { cn } from "@/lib/cn";
import { NetworkIcon } from "./NetworkIcon";
import { Tip } from "./ui";

export function applyFilters(posts: Post[], f: Filters): Post[] {
  const q = f.search.trim().toLowerCase();
  return posts.filter(
    (p) =>
      (!f.networks.length || f.networks.includes(p.network)) &&
      (!f.statuses.length || f.statuses.includes(p.status)) &&
      (!f.assignee || p.assignee === f.assignee) &&
      (!q ||
        `${p.title} ${p.copy} ${p.hashtags} ${p.hook}`
          .toLowerCase()
          .includes(q)),
  );
}

function toggle<T>(arr: T[], v: T) {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export function FilterBar({ assignees }: { assignees: string[] }) {
  const { filters, setFilters, clients, settings, setClient } = useApp();
  const active =
    filters.networks.length +
    filters.statuses.length +
    (filters.assignee ? 1 : 0) +
    (filters.search ? 1 : 0);

  return (
    <div className="card mb-3 flex flex-col gap-2 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search
            size={15}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="input w-56 py-1.5 pl-8"
            placeholder="Buscar…"
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
          />
        </div>

        <select
          className="input w-52 py-1.5"
          value={settings?.currentClientId ?? ""}
          onChange={(e) => void setClient(e.target.value || null)}
          aria-label="Cliente"
        >
          <option value="">Todos los clientes</option>
          {clients
            .filter((c) => !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>

        <select
          className="input w-44 py-1.5"
          value={filters.assignee}
          onChange={(e) => setFilters({ assignee: e.target.value })}
          aria-label="Responsable"
        >
          <option value="">Todo el equipo</option>
          {assignees.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        {active > 0 && (
          <button
            className="btn-ghost ml-auto py-1 text-xs"
            onClick={() =>
              setFilters({
                networks: [],
                statuses: [],
                assignee: "",
                search: "",
              })
            }
          >
            <X size={14} /> Limpiar filtros ({active})
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200/60 pt-2 dark:border-white/5">
        <div className="flex items-center gap-1">
          {NETWORKS.map((n) => (
            <Tip key={n.id} label={n.label}>
              <button
                onClick={() =>
                  setFilters({ networks: toggle(filters.networks, n.id) })
                }
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-lg border transition",
                  filters.networks.includes(n.id)
                    ? "border-miau bg-miau-50 dark:bg-miau/20"
                    : "border-transparent opacity-60 hover:bg-slate-100 hover:opacity-100 dark:hover:bg-slate-800",
                )}
              >
                <NetworkIcon network={n.id} size={16} />
              </button>
            </Tip>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          {STATUSES.map((s) => {
            const on = filters.statuses.includes(s.id);
            return (
              <button
                key={s.id}
                onClick={() =>
                  setFilters({ statuses: toggle(filters.statuses, s.id) })
                }
                className={cn(
                  "chip border transition",
                  on
                    ? "text-white"
                    : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                )}
                style={
                  on ? { background: s.color, borderColor: s.color } : undefined
                }
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: on ? "#fff" : s.color }}
                />
                {s.short.replace(" ✓", "")}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
