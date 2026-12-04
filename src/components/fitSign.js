const MIN_FONT = 28;

export function fitSign(sign) {
  const panel = sign.querySelector(".inscription");
  const text = panel.querySelector("p");
  sign.style.removeProperty("--growth");
  text.style.removeProperty("font-size");
  text.getAnimations().forEach(animation => animation.cancel());

  const fits = () => text.scrollHeight <= panel.clientHeight &&
    text.scrollWidth <= panel.clientWidth;
  if (fits()) return;

  const initialFont = parseFloat(getComputedStyle(text).fontSize);
  let low = MIN_FONT;
  let high = Math.floor(initialFont);
  text.style.fontSize = MIN_FONT + "px";
  if (fits()) {
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      text.style.fontSize = mid + "px";
      if (fits()) low = mid;
      else high = mid - 1;
    }
    text.style.fontSize = low + "px";
    return;
  }

  // A bolted sign can grow vertically but cannot extend past the hinges.
  for (let step = 1; step <= 20; step++) {
    sign.style.setProperty("--growth", step / 20);
    if (fits()) return;
  }

  // Pause at both ends of messages taller than the door.
  const distance = text.scrollHeight - panel.clientHeight;
  if (distance > 0) {
    const duration = distance / 22 + 8;
    text.animate([
      { transform: "translateY(0)", offset: 4 / duration },
      { transform: "translateY(-" + distance + "px)", offset: 1 - 4 / duration },
      { transform: "translateY(-" + distance + "px)", offset: 1 },
    ], { duration: duration * 1000, iterations: Infinity });
  }
}
