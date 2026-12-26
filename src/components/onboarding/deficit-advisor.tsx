"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deficitError } from "@/lib/deficit-input";
import { assessDeficitRisk } from "@/lib/nutrition";

export function DeficitAdvisor({ name, className, defaultValue, required = false }: { name: string; className: string; defaultValue?: number | null; required?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(defaultValue == null ? "" : String(defaultValue));
  const [submitted, setSubmitted] = useState(false);
  // Weight and goal live in sibling fields of the same form; follow them as they change.
  const weight = useSyncExternalStore(subscribeToFields, () => readWeight(input.current?.form), () => 0);
  const goal = useSyncExternalStore(subscribeToFields, () => readGoal(input.current?.form), () => "");
  const error = deficitError(text, goal ? goal === "fat_loss" : required);
  const shownError = text.trim() || submitted ? error : null;

  useEffect(() => { input.current?.setCustomValidity(error ?? ""); }, [error]);

  const assessment = assessDeficitRisk({ weightKg: weight, deficitKcal: error ? 0 : Number(text) });

  return (
    <div>
      <input
        ref={input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        name={name}
        className={className}
        placeholder="kcal por dia"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onInvalid={() => setSubmitted(true)}
        aria-invalid={shownError ? true : undefined}
      />
      {shownError
        ? <p role="alert" className={messageClass("danger")}>{shownError}</p>
        : <p className={messageClass(assessment.level)}>{assessment.message}</p>}
    </div>
  );
}

function subscribeToFields(onChange: () => void) {
  document.addEventListener("input", onChange);
  document.addEventListener("change", onChange);
  return () => {
    document.removeEventListener("input", onChange);
    document.removeEventListener("change", onChange);
  };
}

function readWeight(form: HTMLFormElement | null | undefined) {
  const input = form?.querySelector<HTMLInputElement>('input[name="weight"], input[name="weightKg"]');
  return Number(input?.value.replace(",", ".") ?? 0) || 0;
}

function readGoal(form: HTMLFormElement | null | undefined) {
  return form?.querySelector<HTMLSelectElement>('select[name="goal"]')?.value ?? "";
}

function messageClass(level: "info" | "good" | "warning" | "danger") {
  const base = "mt-2 rounded-2xl border px-3 py-2 text-xs leading-5";
  if (level === "good") return `${base} bg-success/10 text-success`;
  if (level === "warning") return `${base} border-yellow-300/20 bg-yellow-300/10 text-yellow-100`;
  if (level === "danger") return `${base} bg-danger/10 text-danger`;
  return `${base} bg-surface-tertiary text-text-muted`;
}
