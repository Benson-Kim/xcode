import compactLogo from "../assets/brand/logo-compact-on-dark.svg";
import { Skeleton } from "./ui/skeleton";

// The logo at the top of the menu: the organization's uploaded one with its name, or the XCODE compact logo.
export function Brand({
  name = "XCODE",
  subline,
  logo,
  logoAlt,
  loading = false,
}: {
  name?: string;
  subline?: string;
  logo?: string | null;
  logoAlt?: string;
  loading?: boolean;
}) {
  if (loading)
    return (
      <span className="logo" aria-hidden="true">
        <Skeleton className="h-[33px] w-36 opacity-40" />
      </span>
    );
  if (!logo)
    return (
      <span className="logo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lgc" src={compactLogo.src} alt="XCODE" />
      </span>
    );
  return (
    <span className="logo">
      {/* The logo is a data URL from the API, which next/image cannot optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logo}
        alt={logoAlt || name}
        width={33}
        height={33}
        className="mark shrink-0 rounded-[8px] object-contain"
      />
      <span className="txt">
        <span className="wm">{name}</span>
        {subline && <span className="wmsub">{subline}</span>}
      </span>
    </span>
  );
}
