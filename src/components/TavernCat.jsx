import { useEffect, useRef } from "react";
import { createVisit, nextVisit } from "../dragon/visit.js";
import { createPainter } from "../dragon/puppet.js";
import atlas from "../dragon/silver-cat.png";
import "../dragon/visitor.css";

export default function TavernCat() {
  const yard = useRef(null);

  useEffect(() => {
    const scene = yard.current;
    const canvas = scene.querySelector("canvas");
    const barrel = scene.querySelector(".barrel");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const image = new Image();
    let painter, plan, visit, timer, frame, last;
    let elapsed = 0;
    let disposed = false;

    function route(unit) {
      const floor = scene.getBoundingClientRect().bottom;
      const levels = getComputedStyle(scene).getPropertyValue("--treads").trim().split(/\s+/)
        .map(y => (floor - Number(y) * scene.parentElement.clientHeight) / unit);
      return createVisit(scene.clientWidth / unit, barrel.offsetLeft / unit, plan, levels);
    }

    function layout() {
      const unit = scene.getBoundingClientRect().height / 100;
      if (!unit) return;
      painter.resize(unit);
      if (visit) {
        const progress = elapsed / visit.duration;
        visit = route(unit);
        elapsed = progress * visit.duration;
      }
    }

    function draw(now) {
      elapsed += last == null ? 0 : Math.max(0, now - last) / 1000;
      last = now;
      if (elapsed >= visit.duration) {
        schedule();
        return;
      }
      painter.draw(visit.sample(elapsed), plan.side, visit.barrel);
      frame = requestAnimationFrame(draw);
    }

    function arrive() {
      plan = nextVisit(plan);
      const unit = scene.getBoundingClientRect().height / 100;
      if (!unit) return schedule();
      visit = route(unit);
      elapsed = 0;
      last = null;
      frame = requestAnimationFrame(draw);
    }

    function stop() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      visit = null;
      painter?.clear();
    }

    function schedule(first = false) {
      stop();
      if (!painter || motion.matches || disposed) return;
      const delay = first ? 2 + Math.random() * 4 : 35 + Math.random() * 45;
      timer = setTimeout(arrive, delay * 1000);
    }

    const observer = new ResizeObserver(() => { if (painter) layout(); });
    observer.observe(scene);
    observer.observe(scene.parentElement);
    const reset = () => schedule(true);
    motion.addEventListener("change", reset);
    image.src = atlas;
    image.decode().then(() => {
      if (disposed) return;
      painter = createPainter(canvas, image);
      layout();
      reset();
    }).catch(error => console.error("Cat artwork failed to load", error));
    return () => {
      disposed = true;
      observer.disconnect();
      motion.removeEventListener("change", reset);
      stop();
    };
  }, []);

  return (
    <div className="yard" ref={yard} aria-hidden="true">
      <div className="barrel" />
      <canvas />
    </div>
  );
}
