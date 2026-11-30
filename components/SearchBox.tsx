"use client";

import { useEffect, useRef, useState } from "react";
import type { PlanetKey } from "@/lib/planets";

export interface SearchResult {
  id: string;
  name: string;
  feature_type: string | null;
  lon: number;
  lat: number;
  papers: number;
}

export default function SearchBox({
  planet,
  onSelect,
}: {
  planet: PlanetKey;
  onSelect: (r: SearchResult) => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  // Reset when switching planets.
  useEffect(() => {
    setQ("");
    setResults([]);
    setOpen(false);
  }, [planet]);

  // Debounced fetch.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 1) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/${planet}/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => {
          setResults(d.results ?? []);
          setActive(0);
          setOpen(true);
        })
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, planet]);

  // Close on outside click.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const choose = (r: SearchResult) => {
    onSelect(r);
    setQ(r.name);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="absolute left-12 top-4 z-20 w-72 max-w-[80vw]">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search feature…"
        className="w-full rounded-md border border-neutral-700 bg-neutral-900/90 px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 shadow-lg backdrop-blur outline-none focus:border-sky-500"
      />
      {open && results.length > 0 && (
        <ul className="mt-1 max-h-72 overflow-y-auto rounded-md border border-neutral-700 bg-neutral-900/95 py-1 text-sm shadow-xl backdrop-blur">
          {results.map((r, i) => (
            <li
              key={r.id}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(r);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center justify-between gap-2 cursor-pointer px-3 py-1.5 ${
                i === active ? "bg-neutral-800 text-neutral-50" : "text-neutral-200"
              }`}
            >
              <span className="truncate">
                {r.name}
                {r.feature_type && (
                  <span className="ml-2 text-xs text-neutral-500">{r.feature_type}</span>
                )}
              </span>
              <span className="shrink-0 text-xs text-amber-400">{r.papers} papers</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
