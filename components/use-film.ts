import { useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const ease = "power3.out";
const lift = { yPercent: 110, duration: 0.75, stagger: 0.055, ease };
const rise = { opacity: 0, y: 20, duration: 0.55, stagger: 0.08, ease };
export function useFilm(setStep: (step: number) => void) {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion:no-preference)", () => {
      for (const block of document.querySelectorAll(".info,footer .wrap")) {
        const tl = gsap.timeline({
          scrollTrigger: { trigger: block, start: "top 88%", once: true },
        });
        tl.from(block.querySelector("h2"), {
          clipPath: "inset(0 0 100% 0)",
          y: 28,
          duration: 0.75,
          ease,
        }).from(block.querySelectorAll("p,details,.action,.end"), rise, 0.12);
      }
      gsap.from(".screen", {
        rotateX: 12,
        scale: 0.88,
        yPercent: 12,
        transformPerspective: 1300,
        scrollTrigger: {
          trigger: "footer",
          start: "top 98%",
          end: "top 10%",
          scrub: true,
        },
      });
    });
    mm.add(
      "(min-width: 761px) and (min-height: 561px) and (prefers-reduced-motion: no-preference)",
      () => {
        const graph = ".stageFilm > .graph ";
        const g = (s: string) => graph + s;
        let current = -1;
        const tl = gsap.timeline({
          defaults: { ease: "power2.inOut", duration: 0.3 },
          scrollTrigger: {
            trigger: "#product",
            start: "top top",
            end: "bottom bottom",
            scrub: 0.18,
          },
          onUpdate() {
            const step = Math.min(5, Math.floor(this.time() + 0.05));
            if (current !== step) {
              current = step;
              setStep(step);
            }
          },
        });
        gsap.utils.toArray<HTMLElement>(".frame").forEach((frame, i) => {
          if (i) tl.from(frame, { autoAlpha: 0, duration: 0.12 }, i - 0.06);
          const lines = frame.querySelectorAll("b");
          lines.forEach((line, k) =>
            tl.from(
              line.querySelectorAll("em"),
              { ...lift, duration: 0.18, stagger: 0.022 },
              i + (k ? (i < 2 ? 0.29 : 0.08) : 0),
            ),
          );
          tl.from(
            frame.querySelector("p"),
            { opacity: 0, y: 14, duration: 0.2 },
            i + 0.16,
          );
          if (i !== 5)
            tl.to(frame, { autoAlpha: 0, y: -32, duration: 0.19 }, i + 0.76);
        });
        tl.from(g(".parcel"), { scale: 1.45, yPercent: -15, duration: 0.55 }, 0)
          .from(g(".parcel strong"), { opacity: 0, y: 15 }, 0.05)
          .to(g(".parcel"), { scale: 0.74 }, 0.75)
          .from(
            g(".source"),
            {
              opacity: 0,
              xPercent: (i) => (i % 2 ? 35 : -35),
              yPercent: (i) => (i < 2 ? -25 : 25),
              stagger: 0.09,
            },
            0.9,
          )
          .fromTo(
            g(".wires line"),
            { strokeDashoffset: 1 },
            { strokeDashoffset: 0.66, stagger: 0.04 },
            1.05,
          )
          .to(g(".wires line"), { strokeDashoffset: 1 }, 1.5)
          .fromTo(
            g(".source"),
            { scale: 0.9 },
            {
              scale: 1.1,
              xPercent: (i) => (i % 2 ? -15 : 15),
              stagger: 0.04,
              immediateRender: false,
            },
            1.82,
          )
          .to(g(".wires line"), { strokeDashoffset: 0, stagger: 0.065 }, 1.95)
          .from(g(".passport"), { opacity: 0, y: 16 }, 2.23)
          .to(g(".network"), { scale: 0.64, xPercent: -18, opacity: 0 }, 2.65)
          .from(
            g(".vehicle"),
            {
              scale: 0.38,
              xPercent: 48,
              yPercent: -36,
              opacity: 0,
              duration: 0.46,
            },
            2.75,
          )
          .from(
            g(".warning"),
            { clipPath: "inset(0 100% 0 0)", duration: 0.44 },
            3.08,
          )
          .to(g(".warning"), { opacity: 0, y: 24 }, 3.65)
          .to(
            g(".vehicle"),
            { scale: 0.52, xPercent: -58, duration: 0.45 },
            3.65,
          )
          .from(g(".branches"), { scale: 0.91, duration: 0.85 }, 3.89)
          .from(
            g(".branches path"),
            { strokeDashoffset: 1, stagger: 0.12, duration: 0.23 },
            3.88,
          )
          .from(
            g(".result"),
            { opacity: 0, x: 18, stagger: 0.12, duration: 0.16 },
            4.04,
          )
          .to(
            [g(".branches"), g(".vehicle")],
            { opacity: 0, yPercent: -12, duration: 0.24 },
            4.76,
          )
          .from(g(".report"), { opacity: 0, scale: 0.9, y: 24 }, 4.94)
          .from(
            g(".report polyline"),
            { strokeDashoffset: 1, duration: 0.4 },
            5.11,
          )
          .from(
            g(".report div"),
            { opacity: 0, x: -12, stagger: 0.07, duration: 0.16 },
            5.25,
          )
          .to({}, { duration: 0.1 }, 5.9);
      },
    );
    mm.add(
      "((max-width: 760px) or (max-height: 560px)) and (prefers-reduced-motion: no-preference)",
      () => {
        document.querySelectorAll(".frame").forEach((frame) => {
          gsap
            .timeline({
              scrollTrigger: { trigger: frame, start: "top 85%", once: true },
            })
            .from(frame.querySelectorAll("em"), lift)
            .from(frame.querySelector("p"), rise, 0.2);
          gsap.from(frame.querySelector(".graph"), {
            scale: 0.88,
            clipPath: "inset(0 0 100% 0)",
            scrollTrigger: {
              trigger: frame,
              start: "top 75%",
              end: "center 60%",
              scrub: true,
            },
          });
        });
      },
    );
    let active = true;
    const refresh = () => {
      if (active) ScrollTrigger.refresh();
    };
    document.fonts.ready.then(refresh);
    window.addEventListener("load", refresh);
    return () => {
      active = false;
      window.removeEventListener("load", refresh);
      mm.revert();
    };
  }, [setStep]);
}
