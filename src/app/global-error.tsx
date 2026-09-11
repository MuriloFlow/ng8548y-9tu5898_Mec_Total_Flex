"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-zinc-50 antialiased">
        <main className="flex min-h-dvh items-center justify-center px-6">
          <div className="w-full max-w-sm space-y-4 rounded-[1.75rem] border border-zinc-200 bg-white p-8 text-center shadow-lg">
            <h1 className="text-base font-semibold text-zinc-900">Total Flex indisponível</h1>
            <p className="text-sm leading-relaxed text-zinc-500">
              Erro crítico ao abrir o sistema. Recarregue ou feche e abra o app de novo.
            </p>
            <button
              type="button"
              onClick={() => reset()}
              className="h-11 w-full rounded-xl bg-zinc-950 text-sm font-semibold text-white"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-700"
            >
              Recarregar página
            </button>
            {error?.digest ? (
              <p className="text-[11px] text-zinc-400">Ref: {error.digest}</p>
            ) : null}
          </div>
        </main>
      </body>
    </html>
  );
}
