import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui";
import { ChevronDown } from "lucide-react";

export function NoteMenu({
  label,
  trigger,
  children,
  icon = false,
  side = "left",
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  icon?: boolean;
  side?: "left" | "right";
}) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open]);
  return (
    <div
      ref={root}
      className="noteMenu"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          root.current?.querySelector("button")?.focus();
        }
      }}
    >
      <Button
        aria-label={label}
        title={label}
        aria-expanded={open}
        size={icon ? "icon" : "sm"}
        onClick={() => setOpen(!open)}
      >
        {trigger}
        {!icon && <ChevronDown />}
      </Button>
      {open && (
        <div
          className={"noteChoices " + side}
          onClick={(e) => {
            if ((e.target as Element).closest("button")) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
