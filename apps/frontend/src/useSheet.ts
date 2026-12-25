import { useLayoutEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

type Snap = "closed" | "compact" | "expanded";
type Drag = {
  start: number;
  startX: number;
  y: number;
  time: number;
  speed: number;
  height: number;
  max: number;
  scrolling: HTMLElement | null;
  active: boolean;
  pointer?: number;
};
// Project a short flick, but never let velocity skip an entire large panel.
export function sheetSnap(
  expanded: boolean,
  distance: number,
  speed: number,
  travel: number,
): Snap {
  const projected = distance + Math.max(-120, Math.min(120, speed * 105));
  if (!expanded && projected < -42) return "expanded";
  if (projected > 52) return expanded && projected < travel + 75 ? "compact" : "closed";
  return expanded ? "expanded" : "compact";
}
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The resting height is content-driven. Only override it while the user is
// dragging or settling, so that changing stations and rotating still reflow.
export function useSheet(
  ref: RefObject<HTMLElement>,
  expanded: boolean,
  setExpanded: (value: boolean) => void,
  dismiss: () => void,
  enabled: boolean,
  route: string,
) {
  const handlers = useRef({ expanded, setExpanded, dismiss });
  const animation = useRef<Animation>();
  const compactHeight = useRef(0);
  useLayoutEffect(() => {
    handlers.current = { expanded, setExpanded, dismiss };
  });
  const stop = () => {
    animation.current?.cancel();
    animation.current = undefined;
  };
  function settle(snap: Snap) {
    const el = ref.current;
    if (!el) return;
    const before = el.getBoundingClientRect();
    const bottom = el.parentElement!.closest("main")!.getBoundingClientRect().bottom;
    stop();
    el.style.removeProperty("height");
    el.style.removeProperty("max-height");
    el.style.removeProperty("transform");
    delete el.dataset.dragging;
    const { expanded, setExpanded, dismiss } = handlers.current;
    const closing = snap === "closed";
    if (!closing && expanded !== (snap === "expanded")) {
      if (!expanded) compactHeight.current = el.offsetHeight;
      flushSync(() => setExpanded(snap === "expanded"));
    }
    const shift = bottom - before.bottom;
    if (reduced() || !el.animate) {
      if (closing) dismiss();
      return;
    }
    const target = el.offsetHeight;
    const motion = el.animate(
      [
        {
          height: before.height + "px",
          maxHeight: "none",
          transform: "translateY(" + shift + "px)",
        },
        {
          height: target + "px",
          maxHeight: "none",
          transform: closing ? "translateY(102%)" : "translateY(0)",
        },
      ],
      { duration: closing ? 220 : 320, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" },
    );
    animation.current = motion;
    motion.onfinish = () => {
      if (animation.current !== motion) return;
      animation.current = undefined;
      motion.cancel();
      if (closing) handlers.current.dismiss();
    };
  }
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let drag: Drag | undefined;
    let blockUntil = 0;
    function start(target: EventTarget | null, x: number, y: number, pointer?: number) {
      if (!el || !(target instanceof Element)) return;
      blockUntil = 0;
      const rect = el.getBoundingClientRect();
      const top = el.parentElement!.querySelector(".head")!.getBoundingClientRect().bottom + 9;
      const handle = target.closest(".handle,.title,.line-head,.direction");
      const scroller = handle
        ? null
        : target.closest<HTMLElement>(".line-scroll,.remaining,.content");
      if (pointer !== undefined && !handle) return;
      drag = {
        start: y,
        startX: x,
        y,
        time: performance.now(),
        height: rect.height,
        speed: 0,
        max: rect.bottom - top,
        scrolling: scroller,
        active: false,
        pointer,
      };
      if (!handlers.current.expanded && !animation.current) compactHeight.current = el.offsetHeight;
    }
    function move(x: number, y: number, e: Event) {
      if (!drag || !el) return;
      const dy = y - drag.start,
        dx = x - drag.startX;
      if (!drag.active) {
        if (Math.max(Math.abs(dy), Math.abs(dx)) < 6) return;
        const scroll = drag.scrolling;
        // Preserve native momentum while there are more rows in this direction.
        if (
          Math.abs(dx) > Math.abs(dy) ||
          !e.cancelable ||
          (scroll &&
            (dy > 0
              ? scroll.scrollTop > 1
              : handlers.current.expanded ||
                scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - 1))
        ) {
          drag = undefined;
          return;
        }
        drag.active = true;
        stop();
        el.dataset.dragging = "true";
        if (drag.pointer !== undefined) el.setPointerCapture(drag.pointer);
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now(),
        dt = now - drag.time;
      if (dt > 0) drag.speed = (y - drag.y) / Math.max(8, dt);
      drag.y = y;
      drag.time = now;
      const rest = compactHeight.current || drag.height;
      const height = drag.height - dy;
      el.style.maxHeight = "none";
      el.style.height = Math.max(rest, Math.min(drag.max, height)) + "px";
      el.style.transform = "translateY(" + Math.max(0, rest - height) + "px)";
    }
    function end(cancel = false) {
      const gesture = drag;
      drag = undefined;
      if (!gesture?.active) return;
      blockUntil = performance.now() + 360;
      const expanded = handlers.current.expanded;
      const dy = gesture.y - gesture.start;
      const speed = performance.now() - gesture.time > 100 ? 0 : gesture.speed;
      const travel = gesture.height - compactHeight.current;
      settle(sheetSnap(expanded, cancel ? 0 : dy, cancel ? 0 : speed, travel));
    }
    function down(e: PointerEvent) {
      if (e.pointerType !== "touch" && e.button === 0)
        start(e.target, e.clientX, e.clientY, e.pointerId);
    }
    function pointer(e: PointerEvent) {
      if (e.pointerId === drag?.pointer) move(e.clientX, e.clientY, e);
    }
    function up(e: PointerEvent) {
      if (e.pointerId === drag?.pointer) end(e.type === "pointercancel");
    }
    function begin(e: TouchEvent) {
      if (e.touches.length !== 1) return end(true);
      const t = e.touches[0];
      start(e.target, t.clientX, t.clientY);
    }
    function touch(e: TouchEvent) {
      if (e.touches.length !== 1) return end(true);
      const t = e.touches[0];
      move(t.clientX, t.clientY, e);
    }
    function release(e: TouchEvent) {
      end(e.type === "touchcancel");
    }
    function click(e: MouseEvent) {
      if (e.detail && performance.now() < blockUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    el.addEventListener("touchstart", begin, { passive: true });
    el.addEventListener("touchmove", touch, { passive: false });
    el.addEventListener("touchend", release);
    el.addEventListener("touchcancel", release);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", pointer);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      stop();
      el.style.removeProperty("height");
      el.style.removeProperty("max-height");
      el.style.removeProperty("transform");
      delete el.dataset.dragging;
      el.removeEventListener("touchstart", begin);
      el.removeEventListener("touchmove", touch);
      el.removeEventListener("touchend", release);
      el.removeEventListener("touchcancel", release);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", pointer);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, [enabled, route, ref]);
  return () => settle(expanded ? "compact" : "expanded");
}
