import type { Empresa } from "@/lib/empresa";
import { cx } from "@/components/ui";

/** Isotipo de Ordenex (se usa cuando la empresa no ha subido su logo). */
export function IsotipoOrdenex({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="og" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--marca-1)" />
          <stop offset="0.5" stopColor="var(--marca-2)" />
          <stop offset="1" stopColor="var(--marca-3)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#og)" />
      <circle cx="32" cy="32" r="15" fill="none" stroke="var(--color-sobre-marca)" strokeWidth="6" />
      <path d="M41 23 L50 14" stroke="var(--color-sobre-marca)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function LogoEmpresa({ empresa, className }: { empresa: Empresa; className?: string }) {
  if (empresa.logo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={empresa.logo_url} alt={empresa.nombre} className={cx("object-contain", className)} />;
  }
  return <IsotipoOrdenex className={className} />;
}

export function PorOrdenex({ className }: { className?: string }) {
  return (
    <p className={cx("text-xs text-texto-tenue", className)}>
      con tecnología de <span className="font-semibold texto-degradado">Ordenex</span>
    </p>
  );
}
