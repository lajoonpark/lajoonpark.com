/* The site's two alphabets. Names are painted, always in capitals, and everything else is typed. */

/** In ems: how tall a capital is, and how far apart lines are. */
export interface Alphabet { family: string; weight: number; capital: number; leading: number }

export const PAINTED: Alphabet = { family: '"Big Shoulders Display Variable", "Arial Narrow", Impact, sans-serif', weight: 800, capital: 0.8, leading: 0.92 };
export const TYPED: Alphabet = { family: '"JetBrains Mono Variable", ui-monospace, Menlo, monospace', weight: 500, capital: 0.73, leading: 1.5 };

/** For drawing on a canvas. */
export const fontOf = ({ weight, family }: Alphabet, size: number) => `${weight} ${size}px ${family}`;
