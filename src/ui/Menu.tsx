import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/cn";

export type MenuItem = {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
};

/**
 * Small action menu ("⋮"). Rendered over the page (portal), so cards with hidden overflow never cut it;
 * opens below the button, or above when there is no room. Closes on outside click, Escape, scroll, a change of width or selection.
 */
export function Menu({
  label,
  items,
  className,
}: {
  label: string;
  items: MenuItem[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const menuId = useId();
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    if (!open) return;
    const button = rootRef.current?.getBoundingClientRect();
    const list = listRef.current?.getBoundingClientRect();
    if (!button || !list) return;
    const gap = 4;
    const below = button.bottom + gap + list.height <= window.innerHeight - 8;
    const top = below
      ? button.bottom + gap
      : Math.max(8, button.top - gap - list.height);
    const left = Math.min(
      Math.max(8, button.right - list.width),
      window.innerWidth - list.width - 8,
    );
    setStyle({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !listRef.current?.contains(target)
      )
        setOpen(false);
    };
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpen(false);
    // only scrolling that moves the button closes the menu (not e.g. a text field scrolling its own text)
    const close = (event: Event) => {
      const target = event.target;
      if (target === document || (target instanceof Node && target.contains(rootRef.current))) setOpen(false);
    };
    // a phone keyboard closing changes only the height: keep the menu open then
    const width = window.innerWidth;
    const onResize = () => window.innerWidth !== width && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", onResize);
      setStyle({ visibility: "hidden" });
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-surface-2"
      >
        <MoreVertical className="size-5" />
      </button>
      {open &&
        createPortal(
          <ul
            ref={listRef}
            id={menuId}
            role="menu"
            style={style}
            className="fixed z-50 max-h-[calc(100dvh-1rem)] min-w-56 overflow-y-auto rounded-xl border border-border bg-surface py-1 shadow-xl"
          >
            {items.map((item) => (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface-2 disabled:opacity-40",
                    item.danger && "text-danger",
                  )}
                >
                  {item.icon}
                  {item.label}
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}
