import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PLANETS, PLANET_KEYS, isPlanetKey } from "@/lib/planets";
import PlanetMap from "@/components/PlanetMap";

export function generateStaticParams() {
  return PLANET_KEYS.map((planet) => ({ planet }));
}

export default async function PlanetPage({
  params,
}: {
  params: Promise<{ planet: string }>;
}) {
  const { planet } = await params;
  if (!isPlanetKey(planet)) notFound();
  const config = PLANETS[planet];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-1 border-b border-neutral-800 bg-neutral-950 px-4 py-2">
        <span className="mr-4 font-semibold tracking-tight text-neutral-100">
          Planetary Bibliographic Map
        </span>
        <nav className="flex gap-1">
          {PLANET_KEYS.map((key) => (
            <Link
              key={key}
              href={`/${key}`}
              className={`rounded px-3 py-1 text-sm transition-colors ${
                key === planet
                  ? "bg-neutral-100 text-neutral-900"
                  : "text-neutral-300 hover:bg-neutral-800"
              }`}
            >
              {PLANETS[key].label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="relative flex-1">
        <Suspense fallback={<div className="absolute inset-0 bg-neutral-900" />}>
          <PlanetMap config={config} />
        </Suspense>
      </main>
    </div>
  );
}
