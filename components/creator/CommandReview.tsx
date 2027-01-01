"use client";

import type { CommandPreview } from "@/modules/creator/rules";

interface Props {
  title: string;
  preview: CommandPreview | null;
  errors: string[];
  warnings: string[];
  assumptions?: string[];
  unsatisfied?: string[];
  busy?: boolean;
  confirmLabel?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

/**
 * Shows exactly what a command will do before it runs (GDD §22.5): interpreted
 * parameters, assumptions, unmet parts of the request, and blocking errors.
 */
export function CommandReview({ title, preview, errors, warnings, assumptions = [], unsatisfied = [], busy, confirmLabel = "Approve & create", onConfirm, onCancel }: Props) {
  const blocked = errors.length > 0 || !preview;
  return (
    <section className="rounded-lg border border-line bg-abyss/70 p-3 text-sm" aria-label={title}>
      <p className="holo-text text-[10px] text-aura">{title}</p>
      {preview && <p className="mt-1.5 text-ink">{preview.summary}</p>}

      {preview && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {preview.details.map((d) => (
            <div key={d.label} className="contents">
              <dt className="text-dim">{d.label}</dt>
              <dd className="text-ink">{d.value}</dd>
            </div>
          ))}
          {preview.objectsAdded > 0 && (
            <>
              <dt className="text-dim">Simulation cost</dt>
              <dd className="text-ink">
                +{preview.objectsAdded} object{preview.objectsAdded === 1 ? "" : "s"} ({preview.objectsInUniverse + preview.objectsAdded}/{preview.objectBudget} of the object budget)
              </dd>
            </>
          )}
        </dl>
      )}

      {assumptions.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-medium text-dim">Assumptions</p>
          <ul className="ml-4 list-disc text-xs text-ink/80">
            {assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {unsatisfied.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-medium text-ember">Not satisfied</p>
          <ul className="ml-4 list-disc text-xs text-ember/90">
            {unsatisfied.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-amber-200">
          {warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      {errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-red-300" role="alert">
          {errors.map((e) => (
            <li key={e}>✕ {e}</li>
          ))}
        </ul>
      )}

      {(onConfirm || onCancel) && (
        <div className="mt-3 flex gap-2">
          {onConfirm && (
            <button className="btn btn-primary" onClick={onConfirm} disabled={busy || blocked}>
              {busy ? "Working…" : confirmLabel}
            </button>
          )}
          {onCancel && (
            <button className="btn" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
          )}
        </div>
      )}
    </section>
  );
}
