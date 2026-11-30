"use client";

import { useEffect, useMemo, useState } from "react";
import type { PlanetKey } from "@/lib/planets";

interface Stats {
  years: string[];
  papers: number[];
  citations: number[];
  total?: { papers: number; citations: number };
}
interface Paper {
  title: string | null;
  author: string[] | null;
  year: number | null;
  bibcode: string | null;
  pub: string | null;
  citation_count: number | null;
}

export default function FeaturePanel({
  planet,
  feature,
  onClose,
}: {
  planet: PlanetKey;
  feature: { id: string; name: string };
  onClose: () => void;
}) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  // Year selected by clicking a bar → filters the publication list.
  const [selectedYear, setSelectedYear] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelectedYear(null); // reset filter when switching feature
    Promise.all([
      fetch(`/api/${planet}/features/${feature.id}/stats`).then((r) => r.json()),
      fetch(`/api/${planet}/features/${feature.id}/papers`).then((r) => r.json()),
    ])
      .then(([s, p]) => {
        if (!active) return;
        setStats(s);
        setPapers(p.papers ?? []);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [planet, feature.id]);

  const maxPapers = stats ? Math.max(1, ...stats.papers) : 1;

  const shownPapers = useMemo(
    () =>
      selectedYear
        ? papers.filter((p) => p.year != null && String(p.year) === selectedYear)
        : papers,
    [papers, selectedYear]
  );

  return (
    <aside className="absolute right-0 top-0 z-10 flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-neutral-800 bg-neutral-950/95 p-5 text-neutral-200 backdrop-blur">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-neutral-50">{feature.name}</h2>
          <p className="text-xs text-neutral-500">Feature ID {feature.id}</p>
        </div>
        <button
          onClick={onClose}
          className="rounded px-2 py-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
          aria-label="Close"
        >
          ✕
        </button>
      </div>

      {loading && <p className="text-sm text-neutral-500">Loading…</p>}

      {!loading && stats && (
        <section>
          <div className="mb-2 flex gap-4 text-sm">
            <span>
              <span className="font-semibold text-neutral-50">
                {stats.total?.papers ?? 0}
              </span>{" "}
              papers
            </span>
            <span>
              <span className="font-semibold text-neutral-50">
                {stats.total?.citations ?? 0}
              </span>{" "}
              citations
            </span>
          </div>
          {stats.years.length > 0 ? (
            <>
              <p className="mb-1 text-[11px] text-neutral-500">
                Click a year to filter publications
              </p>
              <div className="space-y-0.5">
                {stats.years.map((y, i) => {
                  const active = selectedYear === y;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setSelectedYear(active ? null : y)}
                      title={`${stats.papers[i]} papers in ${y}`}
                      className={`flex w-full items-center gap-2 rounded-sm px-1 py-px text-left text-xs transition-colors hover:bg-neutral-800 ${
                        active ? "bg-neutral-800" : ""
                      }`}
                    >
                      <span
                        className={`w-10 shrink-0 ${active ? "text-amber-300" : "text-neutral-500"}`}
                      >
                        {y}
                      </span>
                      <span className="flex-1">
                        <span
                          className={`block h-3 rounded-sm ${
                            active ? "bg-amber-400" : "bg-sky-500/70"
                          }`}
                          style={{ width: `${Math.max((stats.papers[i] / maxPapers) * 100, 1)}%` }}
                        />
                      </span>
                      <span className={active ? "text-amber-300" : "text-neutral-400"}>
                        {stats.papers[i]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-500">No bibliometrics.</p>
          )}
        </section>
      )}

      {!loading && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-300">
              Publications ({shownPapers.length}
              {selectedYear ? ` in ${selectedYear}` : ""})
            </h3>
            {selectedYear && (
              <button
                type="button"
                onClick={() => setSelectedYear(null)}
                className="rounded px-2 py-0.5 text-xs text-amber-300 hover:bg-neutral-800"
              >
                ✕ clear
              </button>
            )}
          </div>
          {shownPapers.length === 0 ? (
            <p className="text-xs text-neutral-500">No publications{selectedYear ? ` in ${selectedYear}` : ""}.</p>
          ) : (
            <ul className="space-y-2">
              {shownPapers.slice(0, 100).map((p, i) => (
                <li key={i} className="border-b border-neutral-800 pb-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-neutral-300">{p.year ?? "—"}</span>
                    <span className="shrink-0 text-amber-400">{p.citation_count ?? 0} cit.</span>
                  </div>
                  <p className="text-neutral-100">{p.title ?? "(untitled)"}</p>
                  <p className="text-neutral-500">
                    {(p.author ?? []).slice(0, 3).join(", ")}
                    {(p.author?.length ?? 0) > 3 ? " et al." : ""} · {p.pub ?? ""}
                  </p>
                  {p.bibcode && (
                    <a
                      href={`https://ui.adsabs.harvard.edu/abs/${p.bibcode}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sky-400 hover:underline"
                    >
                      {p.bibcode}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </aside>
  );
}
