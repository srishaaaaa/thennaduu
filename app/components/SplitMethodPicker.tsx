"use client";

import React from "react";
import { PAYMENT_METHODS, type MethodCode, type SplitPair } from "@/lib/paymentMethods";

/** Chooses the two payment methods of a split. Picking the other side's method swaps them. */
export default function SplitMethodPicker({ value, onChange }: { value: SplitPair; onChange: (pair: SplitPair) => void }) {
  const pick = (side: 0 | 1, code: MethodCode) => {
    const next: SplitPair = [value[0], value[1]];
    if (next[1 - side] === code) next[1 - side] = value[side];
    next[side] = code;
    onChange(next);
  };

  return (
    <div className="grid grid-cols-2 gap-2">
      {([0, 1] as const).map((side) => (
        <select
          key={side}
          value={value[side]}
          onChange={(e) => pick(side, e.target.value as MethodCode)}
          aria-label={side === 0 ? "First payment method" : "Second payment method"}
          className="w-full bg-white border border-black/10 focus:border-brand rounded-lg px-2 py-1.5 text-xs font-bold text-black focus:outline-none cursor-pointer"
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m.code} value={m.code}>
              {m.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
