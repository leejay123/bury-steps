"use client";

import { Snowfall } from "@namnguyenthanhwork/react-snowfall-effect";

// Kept outside the component: the library restarts the snow whenever these change.
// Drawn as six-armed flakes in icy blues rather than white, so they show on light
// and dark pages alike.
const flake = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="-12 -12 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round">${[0, 60, 120, 180, 240, 300]
      .map((turn) => `<path d="M0 0V-10.5M0-6.5L-2.8-9.3M0-6.5L2.8-9.3" transform="rotate(${turn})"/>`)
      .join("")}</svg>`,
  )}`;
const FLAKES = [flake("#5f9fdc"), flake("#86b9e8"), flake("#a9cdf0")];
const SIZE = { min: 10, max: 22 };
const SPEED = { min: 0.4, max: 1.4 };
const WIND = { min: -0.4, max: 0.4 };
const OPACITY = { min: 0.5, max: 0.95 };
const ROTATION = { enabled: true, speed: { min: -1, max: 1 } };

/** Falling snow (Settings → Site behaviour). Clicks pass through it; hidden when
 * printing and for anyone who has asked their device to reduce motion. */
export function ChristmasSnow() {
  return (
    <Snowfall
      className="motion-reduce:hidden print:hidden"
      images={FLAKES}
      opacity={OPACITY}
      rotation={ROTATION}
      size={SIZE}
      snowflakeCount={45}
      speed={SPEED}
      wind={WIND}
      zIndex={40}
    />
  );
}
