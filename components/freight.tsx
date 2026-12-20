"use client";
import { useRef, useLayoutEffect, useState } from "react";
import {
  Layers,
  ArrowUpRight,
  ArrowDown,
  Menu,
  X,
  PackageCheck,
  Thermometer,
  Truck,
  Route,
  FileCheck2,
} from "lucide-react";
import { scrubFreight } from "./scrub-freight";

export function Intro({ temps }: { temps: number[] }) {
  const track = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(false);
  useLayoutEffect(() => scrubFreight(track.current!), []);
  const cards = [
    [
      PackageCheck,
      "Thermal passport",
      "Link batch BT-721 to its logger, shipment record and required range of 2–8°C.",
    ],
    [
      Thermometer,
      "Logger integrity",
      `Check the ${Math.max(...temps).toFixed(1)}°C peak against missing readings, flat signals and clock errors.`,
    ],
    [
      Truck,
      "Chain of custody",
      "Trace every handoff from the manufacturer in Boston to the hospital in New York.",
    ],
    [
      Route,
      "Incident analysis",
      "Compare each shipment’s time on vehicle R-17 with the refrigeration failure window.",
    ],
    [
      FileCheck2,
      "Quality review",
      "Bring the readings, custody records and exposure findings together in one investigation report.",
    ],
  ] as const;
  return (
    <section id="top" ref={track}>
      <header
        onKeyDown={(e) => {
          if (e.key === "Escape") setMenu(false);
        }}
      >
        <a className="mark" href="#top">
          <Layers />
          THAWTRACE
        </a>
        <nav className={menu ? "expanded" : ""}>
          {["Product", "Technology", "CASCADE", "Documentation"].map((l) => (
            <a
              key={l}
              href={"#" + l.toLowerCase()}
              onClick={() => setMenu(false)}
            >
              {l}
            </a>
          ))}
        </nav>
        <a className="freight-link" href="/app">
          Open platform <ArrowUpRight size={16} />
        </a>
        <button
          className="hamburger"
          aria-label="Toggle navigation"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <div className="freight">
        <video
          muted
          playsInline
          preload="auto"
          poster="/poster.jpg"
          aria-label="A reach stacker lifts a shipping container, turns and lowers it onto a truck."
        >
          <source media="(max-width:900px)" src="/mobile.mp4" />
          <source src="/handling.mp4" />
        </video>
        <div className="billboard" aria-hidden="true">
          Our services
        </div>
        <span className="speed" aria-hidden="true">
          00 KM/H
        </span>
        <div className="reel">
          <div className="reel-intro">
            <h2>
              One shipment.
              <br />
              Every handoff.
              <br />
              <span>One record.</span>
            </h2>
            <div>
              <p>
                120 vaccine vials travel from Boston to New York. Were they kept
                between 2°C and 8°C the entire way?
              </p>
              <p>
                THAWTRACE connects temperature readings with custody records so
                your quality team can see where exposure occurred.
              </p>
            </div>
          </div>
          {cards.map(([Icon, title, text]) => (
            <article key={title}>
              <Icon size={38} strokeWidth={1.5} />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <a className="freight-link next" href="#product">
          Explore the shipment <ArrowDown size={16} />
        </a>
      </div>
      <h1>
        Cold chain
        <br />
        <span>intelligence.</span>
      </h1>
      <div className="prompt">
        <a href="#dispatch">
          <ArrowDown size={18} />
          Scroll to explore
        </a>
        <span>Boston → New York</span>
        <span>TH-1001 &nbsp; / &nbsp; 2–8°C</span>
      </div>
      <div id="dispatch" />
    </section>
  );
}
