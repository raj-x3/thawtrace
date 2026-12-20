export function scrubFreight(track: HTMLElement) {
  const get = (s: string) => track.querySelector<HTMLElement>(s)!;
  const video = track.querySelector("video")!,
    scene = get(".freight"),
    reel = get(".reel"),
    letters = get(".billboard"),
    speed = get(".speed");
  const cards = Array.from(reel.querySelectorAll("article"));
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  let w = 0,
    h = 0,
    travel = 0,
    length = 0,
    offsets: number[] = [],
    prevY = scrollY,
    prevTime = performance.now(),
    velocity = 0,
    frame = 0,
    time = 0,
    disposed = false;
  function seek() {
    if (
      !video.seeking &&
      video.readyState >= 1 &&
      Math.abs(video.currentTime - time) > 1 / 60
    )
      video.currentTime = time;
  }
  function wake() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  function resize() {
    if (reduced.matches) {
      track.style.removeProperty("height");
      time = 0;
      seek();
      return;
    }
    w = scene.clientWidth;
    h = scene.clientHeight;
    travel = reel.offsetWidth + w * 0.45;
    length = (travel / w) * 1.1 * h;
    track.style.height = `${3.4 * h + length}px`;
    offsets = cards.map((card) => card.offsetLeft);
    wake();
  }
  function draw(now: number) {
    frame = 0;
    if (reduced.matches) return;
    const y = Math.max(0, -track.getBoundingClientRect().top),
      q = Math.min(1, y / (2.4 * h)),
      r = Math.max(0, Math.min(1, (y - 2.4 * h) / length));
    const target = q * ((video.duration || 97 / 24) - 1 / 48);
    time += (target - time) * 0.2;
    if (Math.abs(time - target) < 0.001) time = target;
    seek();
    velocity +=
      (Math.min(
        99,
        (Math.abs(scrollY - prevY) * 1000) / Math.max(1, now - prevTime) / 32,
      ) -
        velocity) *
      0.2;
    prevY = scrollY;
    prevTime = now;
    speed.textContent = String(Math.round(velocity)).padStart(2, "0") + " KM/H";
    scene.classList.toggle("settled", q >= 0.94 && video.currentTime >= 3.68);
    const left = w - r * travel;
    reel.style.transform = `translate3d(${left}px,0,0)`;
    letters.style.transform = `translate3d(${w - r * (letters.offsetWidth + w)}px,0,0)`;
    cards.forEach((card, i) =>
      card.style.setProperty(
        "--s",
        `${Math.max(-0.4, Math.min(1.6, (0.98 - (left + offsets[i]) / w) / 0.3)) * 100}%`,
      ),
    );
    if (time !== target || velocity > 0.05) wake();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(scene);
  observer.observe(reel);
  reduced.addEventListener("change", resize);
  video.addEventListener("seeked", wake);
  video.addEventListener("loadedmetadata", wake);
  window.addEventListener("scroll", wake, { passive: true });
  resize();
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("scroll", wake);
    reduced.removeEventListener("change", resize);
    video.removeEventListener("seeked", wake);
    video.removeEventListener("loadedmetadata", wake);
  };
}
