import { Suspense } from "react";
import { Navbar } from "@/components/Navbar";
import { RadarClient } from "@/components/RadarClient";

export default function RadarPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-6 py-20 text-center text-sm text-zinc-400">
              Loading Live Startup Radar...
            </div>
          }
        >
          <RadarClient />
        </Suspense>
      </main>
    </div>
  );
}
