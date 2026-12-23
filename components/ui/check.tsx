import type { InputHTMLAttributes, ReactNode } from "react"

/* ------------------------------------------------------------------ *
 * Checkbox.
 *
 * ## `ds-check` is `accent-color` and almost nothing else, on purpose
 *
 * The tempting move is a custom control — hide the input, draw a div, wire
 * `aria-checked` — which buys a shape and costs the entire native contract:
 * keyboard behaviour, form participation, the OS focus ring, screen-reader
 * announcement, and the tick animation people already know. None of that is
 * worth a rounder corner.
 *
 * It also sets `color-scheme: dark`, without which an *unchecked* box renders
 * as a light control on a dark card — the same class of bug `globals.css`
 * already carries a fix for on `<input type="date">`.
 *
 * ## These are why settings was missing fifteen strings
 *
 * The gap audit's central finding: `settings-forms.tsx` is a column of
 * checkboxes and radios, the design system had neither, and a mock cannot draw
 * a control that does not exist — so those sections were quietly never
 * designed. Nothing flagged it, because the screen still looked finished. It
 * looked finished because everything on it was made of things that had been
 * built.
 * ------------------------------------------------------------------ */

/**
 * A checkbox with its label, and optionally the line under it explaining what
 * turning it on actually does.
 *
 * **The label wraps the input here, and that is safe** — it contains the label
 * text and nothing else, so the accessible name is exactly the label. `note` is
 * a sibling, wired with `aria-describedby`, for the same reason `Field` keeps
 * its hint outside: a control should not be *renamed* by its explanation.
 */
export const Checkbox = ({
  label,
  note,
  id,
  className = "",
  ...input
}: {
  label: string
  note?: ReactNode
} & InputHTMLAttributes<HTMLInputElement>) => {
  const fieldId = id ?? input.name
  const noteId = note ? `${fieldId}-note` : undefined

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2.5">
        <input
          {...input}
          id={fieldId}
          type="checkbox"
          aria-describedby={noteId}
          className={`ds-check ${className}`}
        />
        <span className="ds-text-primary">{label}</span>
      </label>
      {note ? (
        /*
          Indented to the label's text rather than the row's edge, so the
          explanation reads as belonging to the thing above it instead of
          starting a new line of argument. `1.625rem` is the box plus its gap.
        */
        <p id={noteId} className="ds-type-note ds-text-muted pl-[1.625rem]">
          {note}
        </p>
      ) : null}
    </div>
  )
}
