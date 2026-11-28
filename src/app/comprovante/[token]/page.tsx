import { PublicReceiptView } from "@/components/workshop/public-receipt-view";

export const dynamic = "force-dynamic";

export default async function ComprovantePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicReceiptView token={token} />;
}