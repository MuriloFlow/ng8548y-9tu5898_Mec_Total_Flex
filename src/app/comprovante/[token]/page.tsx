import type { Metadata } from "next";
import { PublicReceiptView } from "@/components/workshop/public-receipt-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verificação de comprovante",
  description: "Consulta pública de comprovante de ordem de serviço — somente leitura, sem acesso ao sistema da oficina.",
  robots: { index: false, follow: false },
};

export default async function ComprovantePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicReceiptView token={token} />;
}