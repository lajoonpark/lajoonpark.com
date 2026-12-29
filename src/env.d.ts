/// <reference types="astro/client" />

interface Window {
  /** Only there with `?inspect` in the address. */
  world?: import('./world/start').Inspect;
}
