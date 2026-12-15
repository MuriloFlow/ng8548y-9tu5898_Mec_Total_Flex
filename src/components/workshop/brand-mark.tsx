import NextImage from "next/image";
import { LOGO_SIDEBAR_DATA_URL } from "@/lib/workshop/logo-sidebar-data";

type BrandMarkProps = {
  size?: "sm" | "md" | "lg";
  subtitle?: boolean;
  align?: "center" | "left";
  className?: string;
  /** Tela inicial / boot: só a arte da oficina, sem ícone PWA. */
  splash?: boolean;
};

const sizes = {
  sm: { logoMax: "max-w-[200px]", logoH: "h-12", title: "text-lg", sub: "text-[10px]" },
  md: { logoMax: "max-w-[260px]", logoH: "h-16", title: "text-2xl", sub: "text-[11px]" },
  lg: { logoMax: "max-w-[320px]", logoH: "h-20", title: "text-[1.65rem]", sub: "text-xs" },
} as const;

export function BrandMark({
  size = "md",
  subtitle = true,
  align = "center",
  className = "",
  splash = false,
}: BrandMarkProps) {
  const s = sizes[size];
  const alignClass = align === "left" ? "items-start text-left" : "items-center text-center";

  if (splash) {
    return (
      <div className={`flex flex-col ${alignClass} ${className}`}>
        <NextImage
          src="/assets/splash-logo.png"
          alt="Auto Mecânica Total Flex"
          width={640}
          height={320}
          priority
          className={`${s.logoH} w-auto ${s.logoMax} object-contain`}
        />
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${alignClass} ${className}`}>
      <NextImage
        src="/assets/logo.png"
        alt="Auto Mecânica Total Flex"
        width={320}
        height={160}
        priority
        className={`${s.logoH} w-auto ${s.logoMax} object-contain`}
      />
      {subtitle ? (
        <div className="mt-4 space-y-1">
          <p className={`${s.sub} font-semibold uppercase tracking-[0.28em] text-zinc-400`}>Auto Mecânica</p>
          <p className={`${s.title} font-semibold tracking-[-0.03em] text-zinc-900`}>Total Flex</p>
        </div>
      ) : null}
    </div>
  );
}

export function BrandLogoInline({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URL embutida no bundle (deploy/PWA)
    <img
      src={LOGO_SIDEBAR_DATA_URL}
      alt="Auto Mecânica Total Flex"
      width={220}
      height={88}
      decoding="async"
      className={`h-8 w-auto max-w-[200px] object-contain object-left ${className}`}
    />
  );
}