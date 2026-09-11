"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Total Flex] page error:", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-6">
      <div className="w-full max-w-sm space-y-4 rounded-[1.75rem] border border-zinc-200 bg-white p-8 text-center shadow-card">
        <h1 className="text-base font-semibold text-zinc-900">Algo deu errado</h1>
        <p className="text-sm leading-relaxed text-zinc-500">
          O app encontrou um erro inesperado. Toque abaixo para tentar de novo.
        </p>
        <Button type="button" className="w-full" onClick={() => reset()}>
          Recarregar
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => window.location.assign("/")}>
          Ir para início
        </Button>
      </div>
    </main>
  );
}
