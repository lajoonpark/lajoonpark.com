/* The site's two alphabets. Whatever is painted on concrete has one, and whatever is typed has the other: letters, buttons, and the figure itself. */

/** In ems: how much tighter than usual letters sit, how tall a capital is, and how far apart lines are. */
export interface Alphabet { family: string; weight: number; tighter: number; capital: number; leading: number }

export const PAINTED: Alphabet = { family: '"Big Shoulders Display Variable", "Arial Narrow", Impact, sans-serif', weight: 900, tighter: 0.008, capital: 0.8, leading: 0.97 };
export const TYPED: Alphabet = { family: '"JetBrains Mono Variable", ui-monospace, Menlo, monospace', weight: 800, tighter: 0.04, capital: 0.73, leading: 1.2 };

/** For drawing on a canvas. */
export const fontOf = ({ weight, family }: Alphabet, size: number) => `${weight} ${size}px ${family}`;
