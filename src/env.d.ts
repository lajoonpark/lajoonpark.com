/// <reference types="astro/client" />

interface Window {
  /** Only there with `?inspect` in the address. */
  flight?: import('./world/start').Inspect;
}
