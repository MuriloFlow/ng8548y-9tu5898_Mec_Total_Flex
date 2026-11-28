"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import { formatCurrency, formatDateTime, formatPhone } from "@/lib/workshop/format";
import type { PublicReceiptNotFound, PublicReceiptVerification } from "@/lib/workshop/document-verify";

export function PublicReceiptView({ token }: { token: string }) {
  const [data, setData] = useState<PublicReceiptVerification | PublicReceiptNotFound | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetch(`/api/comprovante/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (active) setData(json as PublicReceiptVerification | PublicReceiptNotFound);
      })
      .catch(() => {
        if (active) setData({ ok: false, message: "Não foi possível verificar este comprovante." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4">
        <p className="text-sm text-zinc-500">Validando comprovante…</p>
      </main>
    );
  }

  if (!data || !data.ok) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-card">
          <XCircle className="mx-auto size-10 text-rose-500" />
          <h1 className="mt-3 text-lg font-semibold text-zinc-900">Comprovante não encontrado</h1>
          <p className="mt-2 text-sm text-zinc-600">{data && !data.ok ? data.message : "Código inválido."}</p>
        </div>
      </main>
    );
  }

  const receipt = data;

  return (
    <main className="min-h-dvh bg-gradient-to-b from-emerald-50/80 to-zinc-50 px-4 py-8">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div className="flex justify-center">
          <Image src="/assets/logo.png" alt="Total Flex" width={180} height={80} className="h-14 w-auto object-contain" />
        </div>

        <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-card">
          <div className="border-b border-emerald-100 bg-emerald-50 px-5 py-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-8 shrink-0 text-emerald-600" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Verificação oficial</p>
                <h1 className="text-lg font-semibold text-zinc-950">Comprovante autêntico</h1>
                <p className="mt-1 text-sm text-emerald-900">{receipt.message}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 px-5 py-4 text-sm">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="size-4" />
              <span className="font-semibold">Registro homologado no sistema da oficina</span>
            </div>
            <div className="flex gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-700">
              <Lock className="mt-0.5 size-4 shrink-0 text-zinc-500" />
              <p className="leading-relaxed">
                Esta página é <strong className="font-semibold text-zinc-900">somente consulta</strong>: confirma os dados
                do comprovante. Não abre o painel da oficina, não permite login e não dá acesso a alterar ordens de
                serviço — apenas quem tem credencial da mecânica entra no sistema interno.
              </p>
            </div>
            <div className="grid gap-2 rounded-xl bg-zinc-50 p-3 text-xs">
              <Row label="Oficina" value={receipt.companyName} />
              <Row label="Telefone" value={formatPhone(receipt.companyPhone)} />
              <Row label="Documento" value={`${receipt.documentTypeLabel} · ${receipt.orderNumber}`} />
              <Row label="Situação da OS" value={receipt.orderStatus} />
              <Row label="Homologação original" value={formatDateTime(receipt.registeredAt)} />
              {receipt.issuedAt !== receipt.registeredAt ? (
                <Row label="Esta versão emitida" value={formatDateTime(receipt.issuedAt)} />
              ) : null}
              <Row label="OS aberta em" value={formatDateTime(receipt.orderOpenedAt)} />
              {receipt.finishedAt ? <Row label="Serviço concluído" value={formatDateTime(receipt.finishedAt)} /> : null}
              <Row label="Versão" value={`v${receipt.documentVersion}`} />
            </div>

            <div className="grid gap-2 rounded-xl border border-zinc-200 p-3 text-xs">
              <Row label="Cliente" value={receipt.customerName} />
              <Row label="CPF" value={receipt.customerCpfMasked} />
              <Row label="Veículo" value={`${receipt.vehicleModel} · ${receipt.vehiclePlate}`} />
            </div>

            {receipt.items.length ? (
              <div className="overflow-hidden rounded-xl border border-zinc-200">
                <div className="bg-zinc-950 px-3 py-2 text-xs font-bold text-white">Serviços registrados</div>
                {receipt.items.map((item, index) => (
                  <div key={`${item.description}-${index}`} className="grid grid-cols-[40px_1fr_auto] gap-2 border-t border-zinc-200 px-3 py-2 text-xs">
                    <span>{item.quantity}x</span>
                    <span>{item.description}</span>
                    <span className="font-semibold">{formatCurrency(item.total)}</span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="rounded-xl border border-zinc-950 p-3 text-xs">
              <div className="flex justify-between py-1">
                <span>Peças</span>
                <span className="font-semibold">{formatCurrency(receipt.totals.parts)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Mão de obra</span>
                <span className="font-semibold">{formatCurrency(receipt.totals.labor)}</span>
              </div>
              <div className="flex justify-between border-t border-zinc-300 py-2 font-bold">
                <span>Total</span>
                <span>{formatCurrency(receipt.totals.grand)}</span>
              </div>
              <p className="text-zinc-500">
                Pago {formatCurrency(receipt.totals.paid)} · Saldo {formatCurrency(receipt.totals.balance)}
              </p>
            </div>

            <p className="text-[11px] leading-relaxed text-zinc-500">
              Código único de verificação (não compartilhe em redes públicas). Este link só exibe este comprovante e
              não substitui o acesso interno da oficina.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-zinc-500">{label}</span>
      <span className="text-right font-medium text-zinc-900">{value}</span>
    </div>
  );
}
