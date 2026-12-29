export interface Project {
  id: 'suitcase' | 'solan' | 'liminal' | 'sienna' | 't3website';
  name: string;
  word: string; // what the snow spells
  line: string;
  link?: { label: string; href: string };
  status?: string; // shown when there's nothing to link to yet
  note?: string;
}

// In the order they come up along the trail.
export const projects: Project[] = [
  {
    id: 'suitcase',
    name: 'Suitcase',
    word: 'SUITCASE',
    line: 'An AI band that plays your feelings, live.',
    link: { label: 'Open Suitcase', href: 'https://suitcase.lajoonpark.com' },
  },
  {
    id: 'solan',
    name: 'Solan',
    word: 'SOLAN',
    line: 'An iPhone app that deals out your email like cards.',
    status: 'Coming to the App Store',
  },
  {
    id: 'liminal',
    name: 'Liminal',
    word: 'LIMINAL',
    line: 'A dreamcore theme for T3 Code.',
    link: { label: 'See it on GitHub', href: 'https://github.com/lajoonpark/Liminal' },
  },
  {
    id: 'sienna',
    name: 'Sienna',
    word: 'SIENNA',
    line: 'YouTube Music, inside a hand-painted 3D record shop.',
    link: { label: 'Visit Sienna', href: 'https://sienna.lajoonpark.com' },
    note: 'Sienna is unofficial, and not affiliated with YouTube or Google.',
  },
  {
    id: 't3website',
    name: 'T3 website',
    word: 'T3 WEBSITE',
    line: 'An unofficial T3 Code homepage with no agreed way down.',
    link: { label: 'See it on GitHub', href: 'https://github.com/lajoonpark/T3-website' },
    note: 'Not made by T3.',
  },
];
