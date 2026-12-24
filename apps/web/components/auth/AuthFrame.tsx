import type { ReactNode } from "react";

import logo from "../../assets/brand/login-logo-on-dark.svg";
import photo from "../../assets/brand/login-tea-estate.jpg";

// The sign-in screen around its form: the photo with the logo on glass, and the form on a card.
export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="signin">
      <header className="siphoto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.src} alt="" />
        <div className="siglass">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} alt="XCODE, Safe and Reliable" />
        </div>
      </header>
      <main className="sipane">
        <i className="sixmark" aria-hidden="true" />
        <div className="sicard">{children}</div>
      </main>
    </div>
  );
}
