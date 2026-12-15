import Image from "next/image";

export default function Loading() {
  return (
    <main className="boot-screen flex min-h-dvh items-center justify-center px-6">
      <div className="w-full max-w-sm rounded-[1.75rem] border border-white/60 bg-white/90 p-8 text-center shadow-[0_24px_80px_-32px_rgba(0,0,0,0.28)] backdrop-blur-xl">
        <Image
          src="/assets/splash-logo.png"
          alt="Auto Mecânica Total Flex"
          width={640}
          height={320}
          priority
          className="mx-auto h-16 w-auto max-w-[260px] object-contain"
        />
        <p className="mt-6 text-sm text-zinc-500">Carregando…</p>
        <div className="mt-4 flex items-center justify-center gap-1.5">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-1.5 rounded-full bg-zinc-900/70"
              style={{ animation: `boot-dot 1.2s ease-in-out ${dot * 0.15}s infinite` }}
            />
          ))}
        </div>
      </div>
    </main>
  );
}