"use client";

import { Particles, ParticlesProvider } from "@tsparticles/react";
import { loadSlim } from "@tsparticles/slim";
import type { ISourceOptions } from "@tsparticles/engine";

const options: ISourceOptions = {
  background: { color: { value: "transparent" } },
  fullScreen: { enable: false },
  fpsLimit: 45,
  particles: {
    color: { value: ["#7dd3fc", "#bae6fd", "#ffffff"] },
    links: { enable: true, color: "#7dd3fc", distance: 145, opacity: 0.2, width: 1 },
    move: { enable: true, speed: 0.45, outModes: { default: "out" } },
    number: { value: 34, density: { enable: true, width: 900, height: 700 } },
    opacity: { value: { min: 0.12, max: 0.42 } },
    shape: { type: "circle" },
    size: { value: { min: 1, max: 2.5 } },
  },
  detectRetina: true,
};

export default function ParticleField() {
  return <ParticlesProvider init={loadSlim}>
    <Particles id="semapach-network" className="absolute inset-0" options={options} />
  </ParticlesProvider>;
}
