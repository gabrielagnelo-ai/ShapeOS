"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { placeMenu, placeMenuAcross, type MenuBounds } from "@/lib/menu-position";

export type FoodOption = {
  id: string;
  name: string;
  category: string | null;
  kcalPer100g?: number;
};

export function FoodSearchField({
  foods,
  className = "h-12 w-full rounded-[14px] bg-fill px-4 outline-none",
  placeholder = "Digite o alimento. Ex: frango, arroz, banana",
  defaultFood,
}: {
  foods: FoodOption[];
  className?: string;
  placeholder?: string;
  defaultFood?: FoodOption;
}) {
  const [query, setQuery] = useState(defaultFood?.name ?? "");
  const [selectedId, setSelectedId] = useState(defaultFood?.id ?? "");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    input.current?.setCustomValidity(selectedId ? "" : "Escolha um alimento na lista de resultados.");
  }, [selectedId, query]);

  const matches = useMemo(() => {
    const normalizedQuery = normalize(query);
    if (!normalizedQuery) return foods.slice(0, 12);

    const terms = normalizedQuery.split(" ").filter(Boolean);
    return foods
      .filter((food) => {
        const searchable = normalize(`${food.name} ${food.category ?? ""}`);
        return terms.every((term) => searchable.includes(term));
      })
      .slice(0, 14);
  }, [foods, query]);

  // The cards around the field clip and paint over anything inside them (overflow and
  // backdrop-filter), so the list goes to the top layer and follows the field from there.
  // It stays in the DOM here, so focus, blur and the form behave as before. Without the
  // Popover API it keeps the absolute position from its classes.
  useLayoutEffect(() => {
    const list = menu.current;
    const root = wrapper.current;
    const field = input.current;
    if (!open || !list || !root || !field || typeof list.showPopover !== "function") return;
    if (!list.matches(":popover-open")) list.showPopover();

    const place = () => {
      const box = root.getBoundingClientRect();
      const anchor = { top: field.getBoundingClientRect().top, bottom: box.bottom, left: box.left, width: box.width };
      const bounds = visibleBounds();
      const across = placeMenuAcross(anchor, bounds);
      Object.assign(list.style, { position: "fixed", right: "auto", bottom: "auto", left: `${across.left}px`, width: `${across.width}px` });
      // scrollHeight ignores maxHeight, so measuring does not reset the list's scroll.
      const spot = placeMenu(anchor, bounds, list.scrollHeight + list.offsetHeight - list.clientHeight);
      Object.assign(list.style, {
        top: `${spot.top}px`,
        maxHeight: `${spot.maxHeight}px`,
        visibility: anchor.bottom < bounds.top || anchor.top > bounds.bottom ? "hidden" : "",
      });
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    observer.observe(document.body);
    const viewport = window.visualViewport;
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    };
  }, [open, matches]);

  // Arrow keys keep the highlighted option in view, without scrolling the page.
  useEffect(() => {
    const list = menu.current;
    const option = list?.children[highlighted] as HTMLElement | undefined;
    if (!list || !option) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }, [highlighted]);

  function selectFood(food: FoodOption) {
    setQuery(food.name);
    setSelectedId(food.id);
    setOpen(false);
    setHighlighted(-1);
    input.current?.setCustomValidity("");
  }

  return (
    <div ref={wrapper} className="relative min-w-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <input type="hidden" name="foodId" value={selectedId} />
      <input
        ref={input}
        role="combobox"
        aria-label={placeholder}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-results`}
        aria-activedescendant={open && highlighted >= 0 && matches[highlighted] ? `${id}-${highlighted}` : undefined}
        aria-describedby={`${id}-hint`}
        name="foodQuery"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelectedId("");
          setOpen(true);
          setHighlighted(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") { setOpen(false); return; }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setHighlighted((current) => Math.max(0, Math.min(matches.length - 1, current + (event.key === "ArrowDown" ? 1 : -1))));
          }
          if (event.key === "Enter" && open && highlighted >= 0 && matches[highlighted]) {
            event.preventDefault();
            selectFood(matches[highlighted]);
          }
        }}
        autoComplete="off"
        className={className}
        placeholder={placeholder}
        required
      />
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-text-muted">{selectedId ? "Alimento selecionado." : "Digite e escolha uma opção da lista."}</p>
      {open ? (
        <div ref={menu} popover="manual" id={`${id}-results`} role="listbox" aria-label="Alimentos encontrados" onMouseDown={(event) => event.preventDefault()} className="glass-menu absolute left-0 right-0 top-[calc(100%+8px)] z-50 m-0 max-h-72 overflow-y-auto overscroll-contain rounded-[22px] p-1.5 text-text-primary">
          {matches.length ? (
            matches.map((food, index) => (
              <button
                key={food.id}
                type="button"
                role="option"
                id={`${id}-${index}`}
                tabIndex={-1}
                aria-selected={food.id === selectedId}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectFood(food)}
                className={`flex w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left hover:bg-fill-strong focus:bg-fill-strong focus:outline-none ${highlighted === index ? "bg-fill-strong" : ""}`}
              >
                <span className="min-w-0 flex-1 text-sm font-medium text-text-primary">{food.name}<span className="mt-0.5 block text-xs font-normal text-text-muted">{food.category ?? "Base"}{food.kcalPer100g !== undefined ? ` · ${Math.round(food.kcalPer100g)} kcal/100 g` : ""}</span></span>
              </button>
            ))
          ) : (
            <div className="p-3 text-sm leading-6 text-text-muted">
              Nenhum alimento encontrado. Tente outro termo ou cadastre-o na área Alimentos.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The visible viewport (it shrinks with the keyboard), minus the floating navigation. */
function visibleBounds(): MenuBounds {
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  let top = viewport?.offsetTop ?? 0;
  let bottom = top + (viewport?.height ?? window.innerHeight);
  const right = left + (viewport?.width ?? document.documentElement.clientWidth);
  for (const bar of document.querySelectorAll<HTMLElement>("[data-overlay]")) {
    const box = bar.getBoundingClientRect();
    if (!box.height) continue;
    if (bar.dataset.overlay === "top") top = Math.max(top, box.bottom);
    else bottom = Math.min(bottom, box.top);
  }
  return { top, bottom, left, right: Math.min(right, document.documentElement.clientWidth + left) };
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
