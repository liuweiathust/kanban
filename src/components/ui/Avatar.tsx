import { cn } from "@/lib/client/cn";
import { initials, hueFromString } from "@/lib/client/format";

type Size = "xs" | "sm" | "md" | "lg";

const sizes: Record<Size, string> = {
  xs: "h-5 w-5 text-[9px]",
  sm: "h-6 w-6 text-[10px]",
  md: "h-7 w-7 text-[11px]",
  lg: "h-9 w-9 text-sm",
};

export function Avatar({
  name,
  seed,
  size = "md",
  className,
  title,
}: {
  name: string;
  seed?: string;
  size?: Size;
  className?: string;
  title?: string;
}) {
  const hue = hueFromString(seed ?? name);
  return (
    <span
      title={title ?? name}
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold text-white ring-1 ring-black/5",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: `hsl(${hue} 52% 45%)` }}
    >
      {initials(name)}
    </span>
  );
}
