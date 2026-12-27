"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Lightbulb, LightbulbOff, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildStages, lightTones, site } from "@/lib/content";
import { useNearViewport, useReducedMotion, useWebGL } from "../three/hooks";
import type { View } from "../three/RoomScene";

const RoomScene = dynamic(() => import("../three/RoomScene"), { ssr: false });

const LAST = buildStages.length - 1;
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

// Scroll through the section and the room finishes itself; drag to look around.
export default function BuildExperience() {
  const section = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const target = useRef(0);
  const view = useRef<View>({ yaw: 0, pitch: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [stage, setStage] = useState(0);
  const [on, setOn] = useState(true);
  const [tone, setTone] = useState(0);
  const [ready, setReady] = useState(false);
  const reduced = useReducedMotion();
  const supported = useWebGL();
  const { near, visible } = useNearViewport(section);

  // Distance scrolled inside the section, as 0..LAST.
  useEffect(() => {
    const update = () => {
      const el = section.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      const p = Math.max(0, Math.min(1, -rect.top / span));
      // hold the finished room for the last stretch
      target.current = Math.min(LAST, p * (LAST + 0.4));
      setStage(Math.round(target.current));
      if (bar.current) bar.current.style.transform = `scaleX(${target.current / LAST})`;
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function goTo(i: number) {
    const el = section.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + (i / (LAST + 0.4)) * span, behavior: reduced ? "auto" : "smooth" });
  }

  const look = (yaw: number, pitch: number) => {
    view.current = { yaw: clamp(yaw, 0.5), pitch: clamp(pitch, 0.18) };
  };

  return (
    <section
      id="build"
      ref={section}
      aria-label="Watch a room being finished, stage by stage"
      className="relative h-[520svh] bg-[#14120f] text-white">
      <div className="sticky top-0 h-svh overflow-hidden">
        {/* Photo shown until the 3D room is up, and instead of it without WebGL. */}
        {(!ready || !supported) && (
          <div className="absolute inset-0">
            <Image
              src={buildStages[supported ? 0 : stage].photo}
              alt=""
              fill
              sizes="100vw"
              className="object-cover opacity-60"
            />
          </div>
        )}

        {supported && near && (
          <div
            role="application"
            tabIndex={0}
            aria-label="3D room. Drag or use the arrow keys to look around."
            // Horizontal drags turn the room; vertical ones still scroll the page on touch.
            className="absolute inset-0 cursor-grab touch-pan-y select-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none focus-visible:ring-inset active:cursor-grabbing"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const from = drag.current;
              if (!from) return;
              look(
                view.current.yaw - (e.clientX - from.x) * 0.004,
                view.current.pitch + (e.clientY - from.y) * 0.002,
              );
              drag.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onKeyDown={(e) => {
              const step = {
                ArrowLeft: [-0.1, 0],
                ArrowRight: [0.1, 0],
                ArrowUp: [0, -0.04],
                ArrowDown: [0, 0.04],
              }[e.key];
              if (!step) return;
              e.preventDefault();
              look(view.current.yaw + step[0], view.current.pitch + step[1]);
            }}>
            <RoomScene
              target={target}
              view={view}
              lights={{ on, color: lightTones[tone].color }}
              reduced={reduced}
              active={visible}
              onReady={() => setReady(true)}
            />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/85 via-transparent to-black/50" />

        <div className="pointer-events-none absolute inset-x-0 top-16 mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <p className="text-xs font-medium tracking-[0.2em] text-white/60 uppercase">
            How a room comes together
          </p>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-24 sm:px-6 md:pb-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div key={stage} aria-live="polite" className="max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500 motion-reduce:animate-none">
              <p className="text-xs text-white/60 tabular-nums">
                {String(stage + 1).padStart(2, "0")} / {String(buildStages.length).padStart(2, "0")}
              </p>
              <h2 className="text-3xl font-medium sm:text-4xl">{buildStages[stage].title}</h2>
              <p className="mt-2 text-white/80">{buildStages[stage].text}</p>
              {stage === LAST && (
                <a
                  href={site.whatsappQuote}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto mt-3 inline-flex h-11 items-center rounded-full bg-white px-5 text-sm font-medium text-neutral-900 transition-transform hover:scale-105">
                  Get a room like this
                </a>
              )}
            </div>

            {supported && (
              <div className="pointer-events-auto flex items-center gap-2 self-start rounded-full border border-white/15 bg-black/50 p-1.5 backdrop-blur md:self-auto">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label="Room lights"
                  disabled={stage < 3}
                  onClick={() => setOn((v) => !v)}
                  className="flex size-9 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-40">
                  {on ? <Lightbulb className="size-4" /> : <LightbulbOff className="size-4" />}
                </button>
                {lightTones.map((t, i) => (
                  <button
                    key={t.label}
                    type="button"
                    aria-pressed={tone === i}
                    disabled={stage < 3}
                    onClick={() => {
                      setTone(i);
                      setOn(true);
                    }}
                    className={cn(
                      "flex h-9 items-center gap-1.5 rounded-full px-3 text-xs transition-colors disabled:opacity-40",
                      tone === i ? "bg-white text-neutral-900" : "hover:bg-white/15",
                    )}>
                    <span className="size-2.5 rounded-full border border-black/20" style={{ background: t.color }} />
                    {t.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Reset view"
                  onClick={() => look(0, 0)}
                  className="flex size-9 items-center justify-center rounded-full transition-colors hover:bg-white/15">
                  <RotateCcw className="size-4" />
                </button>
              </div>
            )}
          </div>

          <div className="pointer-events-auto relative">
            <span className="absolute inset-x-0 top-0 h-px bg-white/20" />
            <span ref={bar} className="absolute inset-x-0 top-0 h-px origin-left scale-x-0 bg-accent" />
            <ol className="grid grid-cols-6">
              {buildStages.map((s, i) => (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={i === stage ? "step" : undefined}
                    className={cn(
                      "w-full pt-3 pb-1 text-left text-xs transition-colors hover:text-white",
                      i <= stage ? "text-white" : "text-white/45",
                    )}>
                    <span className="hidden sm:inline">{s.label}</span>
                    <span className="tabular-nums sm:hidden">{i + 1}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
