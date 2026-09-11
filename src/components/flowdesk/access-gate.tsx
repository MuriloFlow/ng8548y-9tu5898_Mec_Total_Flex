import type { ReactNode } from "react";
import { Suspense } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { fetchEntitlement } from "@/lib/flowdesk/client";
import { FlowdeskBlockedScreen } from "./blocked-screen";
import { FlowdeskLiveMonitor } from "./live-monitor";

async function FlowdeskGateInner({ children }: { children: ReactNode }) {
  noStore();
  try {
    const result = await fetchEntitlement({ fresh: true });
    if (!result.allowed && !result.degraded) {
      return <FlowdeskBlockedScreen entitlement={result.entitlement} />;
    }
  } catch (error) {
    console.warn("[flowdesk] gate fail-open:", error);
  }

  return <FlowdeskLiveMonitor>{children}</FlowdeskLiveMonitor>;
}

function FlowdeskGateFallback() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-6">
      <p className="text-sm font-medium text-zinc-500">Verificando acesso…</p>
    </main>
  );
}

/**
 * Checagem inicial no servidor + monitoramento contínuo no cliente (sem F5).
 */
export function FlowdeskAccessGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FlowdeskGateFallback />}>
      <FlowdeskGateInner>{children}</FlowdeskGateInner>
    </Suspense>
  );
}
