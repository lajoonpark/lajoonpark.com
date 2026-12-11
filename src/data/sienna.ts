// Sienna, the one project on the site. Every fact here comes from Sienna's README:
// no numbers (stars, users, downloads) and nothing read from an API.

export const sienna = {
  name: 'Sienna',
  url: 'https://sienna.lajoonpark.com',
  repo: 'https://github.com/lajoonpark/Sienna',
  sourceBranch: 'https://github.com/lajoonpark/Sienna/tree/dev',
  tagline: 'A free, open-source YouTube Music app where your music lives in a hand-painted 3D record shop.',
  source: [
    'git clone --branch dev https://github.com/lajoonpark/Sienna.git',
    'cd Sienna/app',
    'npm install',
    'npm run dev',
  ],
  specs: [
    { label: 'Price', value: 'Free' },
    { label: 'License', value: 'MIT' },
    { label: 'Built with', value: 'Electron + Three.js' },
    { label: 'Runs on', value: 'macOS, Windows, Linux' },
  ],
  disclaimer: 'Sienna is an unofficial app, not affiliated with YouTube or Google.',
  shot: {
    src: '/shots/sienna-intro-dusk.jpg',
    width: 1280,
    height: 602,
    alt: 'Sienna’s hand-painted shop front on a street at dusk: lit arched windows, string lights strung beneath the painted Sienna sign, record crates and potted orange trees by the door, a café table under an orange umbrella and a bicycle against the wall.',
  },
};
