"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { navLinks } from "@/lib/content";

// Underlines the section currently in the middle of the screen.
export default function NavLinks() {
  const [current, setCurrent] = useState("");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const href = `#${entry.target.id}`;
          if (entry.isIntersecting) setCurrent(href);
          else setCurrent((c) => (c === href ? "" : c));
        }
      },
      { rootMargin: "-50% 0px -49% 0px" },
    );
    for (const link of navLinks) {
      const el = document.querySelector(link.href);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <ul className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
      {navLinks.map((link) => (
        <li key={link.href}>
          <a
            href={link.href}
            aria-current={current === link.href ? "true" : undefined}
            className={cn(
              "relative py-1 transition-colors hover:text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform hover:after:scale-x-100",
              current === link.href && "text-foreground after:scale-x-100",
            )}>
            {link.label}
          </a>
        </li>
      ))}
    </ul>
  );
}
