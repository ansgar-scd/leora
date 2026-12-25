import React from 'react';

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid p-1 rounded-full"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        backgroundColor: 'var(--bg-satin)',
        border: '1px solid var(--border-gold-hairline)',
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className="tap-scale py-2 px-3 rounded-full text-[13px] font-semibold transition-colors"
            style={{
              backgroundColor: active ? 'var(--accent-gold)' : 'transparent',
              color: active ? 'var(--text-on-gold)' : 'var(--text-on-dark-secondary)',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
