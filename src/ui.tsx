import { useRef, type ComponentProps, type ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  ChevronRight,
  CircleCheck,
  Info,
  LockKeyhole,
  OctagonX,
  TriangleAlert,
} from "./icons";

export function SaveStatus({
  status,
  warning = false,
}: {
  status: string;
  warning?: boolean;
}) {
  const failed = status.startsWith("저장 실패");
  const state = failed
    ? "error"
    : warning
      ? "warning"
      : status === "저장됨"
        ? "success"
        : "pending";
  const Icon = failed ? OctagonX : warning ? TriangleAlert : CircleCheck;
  return (
    <small className="saveStatus" role="status" data-state={state}>
      {state !== "pending" && <Icon aria-hidden="true" />}
      {failed ? "저장 실패" : status}
    </small>
  );
}

export function Hint({ text, lock = false }: { text: string; lock?: boolean }) {
  const Icon = lock ? LockKeyhole : Info;
  const tip = useRef<HTMLSpanElement>(null);
  function show(target: HTMLElement) {
    const el = tip.current;
    if (!el || el.matches(":popover-open")) return;
    el.showPopover();
    const rect = target.getBoundingClientRect();
    const left = rect.left + (rect.width - el.offsetWidth) / 2;
    const below = rect.bottom + 8;
    el.style.left =
      Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8)) +
      "px";
    el.style.top =
      Math.max(
        8,
        below + el.offsetHeight > window.innerHeight - 8
          ? rect.top - el.offsetHeight - 8
          : below,
      ) + "px";
  }
  function hide() {
    tip.current?.hidePopover();
  }
  return (
    <span
      className="inline-flex align-middle text-[var(--quiet)] cursor-help"
      role="img"
      aria-label={text}
      tabIndex={0}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={hide}
      onPointerEnter={(e) => show(e.currentTarget)}
      onPointerLeave={hide}
      onKeyDown={(e) => {
        if (e.key === "Escape") hide();
      }}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span ref={tip} role="tooltip" className="studioTip" popover="manual">
        {text}
      </span>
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
  "studioButton inline-flex items-center justify-center shrink-0 transition-colors disabled:cursor-default",
  {
    variants: {
      variant: {
        primary: "isPrimary",
        muted: "isMuted",
        outline:
          "border border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--hover)]",
        ghost:
          "hover:bg-[var(--hover)] text-[var(--sub)] hover:text-[var(--ink)]",
      },
      size: {
        normal: "normalButton",
        sm: "smallButton",
        icon: "iconButton",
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
