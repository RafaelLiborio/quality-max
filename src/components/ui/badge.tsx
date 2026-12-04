import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--gmax-blue)]/40",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[var(--gmax-blue)] text-white hover:bg-[var(--gmax-blue-hover)]",
        secondary:
          "border-[var(--gmax-border)] bg-[var(--gmax-surface-muted)] text-[var(--gmax-text)]",
        destructive:
          "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300",
        outline:
          "border-[var(--gmax-border)] bg-transparent text-[var(--gmax-text)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
