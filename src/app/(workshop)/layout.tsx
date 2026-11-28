import type { ReactNode } from "react";
import { FlowdeskAccessGate } from "@/components/flowdesk/access-gate";

export default function WorkshopLayout({ children }: { children: ReactNode }) {
  return <FlowdeskAccessGate>{children}</FlowdeskAccessGate>;
}