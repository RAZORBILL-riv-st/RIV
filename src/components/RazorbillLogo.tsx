import React from "react";

export interface RazorbillLogoProps {
  /** Background surface contrast: "dark" renders white artwork; "light" renders dark charcoal artwork. */
  surface?: "light" | "dark";
  /** "wordmark" renders the full Razorbill Intellectual Vault lockup; "mark" renders the emblem icon. */
  variant?: "wordmark" | "mark";
  className?: string;
  alt?: string;
}

const ASSET_MAP = {
  dark: {
    wordmark: {
      src: "/brand/razorbill-wordmark-white.png",
      width: 1024,
      height: 467,
    },
    mark: {
      src: "/brand/razorbill-mark-white.png",
      width: 435,
      height: 529,
    },
  },
  light: {
    wordmark: {
      src: "/brand/razorbill-wordmark-dark.png",
      width: 1024,
      height: 467,
    },
    mark: {
      src: "/brand/razorbill-mark-dark.png",
      width: 435,
      height: 529,
    },
  },
} as const;

export function RazorbillLogo({
  surface = "light",
  variant = "wordmark",
  className,
  alt = "Razorbill — Intellectual Vault",
}: RazorbillLogoProps) {
  const asset = ASSET_MAP[surface][variant];
  const defaultSize =
    variant === "wordmark" ? "h-9 w-auto" : "h-8 w-auto";

  return (
    <img
      src={asset.src}
      alt={alt}
      width={asset.width}
      height={asset.height}
      className={`${defaultSize} select-none object-contain ${className ?? ""}`}
      draggable={false}
    />
  );
}

