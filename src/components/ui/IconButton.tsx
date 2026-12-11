"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/client/cn";

type Variant = "ghost" | "secondary" | "danger";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  ghost: "text-subtle hover:text-fg hover:bg-surface-hover",
  secondary: "bg-surface text-fg border border-border hover:bg-surface-hover",
  danger: "text-subtle hover:text-danger hover:bg-danger-soft",
};

const sizes: Record<Size, string> = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
};

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  "aria-label": string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ variant = "ghost", size = "md", className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-55 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  ),
);
IconButton.displayName = "IconButton";
