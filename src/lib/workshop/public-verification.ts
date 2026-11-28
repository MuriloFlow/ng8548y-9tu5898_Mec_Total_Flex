/** URL pública de verificação do comprovante (QR code do PDF). */
export function buildPublicVerificationUrl(publicToken: string): string {
  const path = `/comprovante/${encodeURIComponent(publicToken)}`;

  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`;
  }

  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (fromEnv) return `${fromEnv}${path}`;

  const vercel = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "";
  return vercel ? `${vercel}${path}` : path;
}

export async function createVerificationQrDataUrl(url: string): Promise<string> {
  const QRCode = await import("qrcode");
  return QRCode.toDataURL(url, {
    width: 200,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#18181b", light: "#ffffff" },
  });
}