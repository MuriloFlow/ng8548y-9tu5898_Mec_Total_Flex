/** Código único do comprovante (QR / link público). Inclui nonce para não ser adivinhável. */
export function buildPublicDocumentToken(orderNumber: string, type: string, version: number): string {
  const slug = orderNumber.toLowerCase().replace(/[^a-z0-9]/g, "-").replace(/-+/g, "-");
  const typeSlug = type.replace(/_/g, "-");
  const nonce =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${slug}-${typeSlug}-v${version}-${nonce}`.replace(/[^a-z0-9-]/g, "-");
}

export function isValidPublicVerificationToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 96) return false;
  if (/[./\\]/.test(trimmed)) return false;
  return /^[a-z0-9][a-z0-9-]*$/i.test(trimmed);
}