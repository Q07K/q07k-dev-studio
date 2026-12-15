import { type ComponentProps, type ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { ChevronRight, Info, LockKeyhole } from "lucide-react";

export function Hint({ text, lock = false }: { text: string; lock?: boolean }) {
  const Icon = lock ? LockKeyhole : Info;
  return (
    <span
      className="inline-flex align-middle text-[var(--quiet)] cursor-help"
      role="img"
      aria-label={text}
      title={text}
    >
      <Icon className="size-3.5" aria-hidden="true" />
    </span>
  );
}

export function ThumbnailStyle() {
  return (
    <div className="styleSwatch">
      <span>크림색 모눈종이 · 갈색 색연필</span>
      <i />
      <i />
      <i />
    </div>
  );
}

export function StudioBrand() {
  return (
    <span className="brand" lang="en">
      <img src="/avatar.png" width="40" height="40" alt="" />
      <span>
        Q07K<span className="brand-domain">.dev</span>
      </span>
      <span className="brand-product">Studio</span>
    </span>
  );
}

const buttons = cva(
  "inline-flex items-center justify-center shrink-0 gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-default",
  {
    variants: {
      variant: {
        primary: "bg-[var(--rust)] text-white hover:brightness-95",
        muted: "bg-[var(--soft)] text-[var(--accent)]",
        outline:
          "border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--hover)]",
        ghost:
          "hover:bg-[var(--hover)] text-[var(--sub)] hover:text-[var(--ink)]",
      },
      size: {
        normal: "px-3.5 min-h-9 text-sm",
        sm: "px-2.5 min-h-8 text-[13px]",
        icon: "size-8",
      },
    },
    defaultVariants: { variant: "ghost", size: "normal" },
  },
);
export function Button({
  variant,
  size,
  className,
  asChild,
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof buttons> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={twMerge(clsx(buttons({ variant, size }), className))}
      {...props}
    />
  );
}
export function Group({
  name,
  icon,
  children,
  onClick,
  open,
  active,
  count,
}: {
  name: string;
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
  open?: boolean;
  active?: boolean;
  count?: number;
}) {
  return (
    <details open={open}>
      <summary>
        <button
          onClick={(e) => {
            e.preventDefault();
            onClick();
          }}
          className={active ? "selected" : ""}
        >
          {icon}
          {name}
          <small>{count}</small>
        </button>
        <span aria-label={name + " 펼치기"}>
          <ChevronRight size={15} />
        </span>
      </summary>
      <div className="subnav">{children}</div>
    </details>
  );
}
export function Head({
  title,
  more,
  children,
}: {
  title: string;
  more?: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="sectionTitle">
      <h2>{title}</h2>
      {more ? (
        <Button size="sm" onClick={more}>
          전체 보기
          <ChevronRight size={14} />
        </Button>
      ) : (
        children
      )}
    </header>
  );
}
