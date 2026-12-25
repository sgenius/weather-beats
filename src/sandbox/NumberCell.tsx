import { useState } from 'react';
import { clamp } from '../sonification/mathHelpers';

interface NumberCellProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}

/**
 * A number input that keeps in-progress text ("" while cleared, "-" while
 * starting a negative) instead of writing 0 back mid-edit, and commits only
 * finite numbers, clamped to [min, max] since the min/max attributes alone
 * don't stop typed or pasted values. Blurring shows the committed value.
 */
export function NumberCell({
  label,
  value,
  min = -Infinity,
  max = Infinity,
  disabled,
  onCommit,
}: NumberCellProps) {
  const [text, setText] = useState<string | null>(null);

  return (
    <input
      type="number"
      aria-label={label}
      // Fractional values are valid: amounts like 0.5 mm, and the 0.1
      // steps "fill trend" produces. Arrow keys still move by 1.
      step="any"
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      disabled={disabled}
      value={text ?? String(value)}
      onChange={(e) => {
        setText(e.target.value);
        const parsed = e.target.valueAsNumber;
        if (Number.isFinite(parsed)) onCommit(clamp(parsed, min, max));
      }}
      onBlur={() => setText(null)}
    />
  );
}
