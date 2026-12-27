"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Leans a card towards the mouse and moves a soft highlight across it.
export default function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("tilt", className)}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        el.style.setProperty("--rx", `${(0.5 - y) * 7}deg`);
        el.style.setProperty("--ry", `${(x - 0.5) * 7}deg`);
        el.style.setProperty("--mx", `${x * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
      }}
      onPointerLeave={(e) => {
        e.currentTarget.style.removeProperty("--rx");
        e.currentTarget.style.removeProperty("--ry");
      }}>
      {children}
    </div>
  );
}
