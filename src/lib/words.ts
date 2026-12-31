/** Every word on the site. */
export const WORDS = {
  name: "Lajoon Park",
  title: "Lajoon Park",
  description: "Lajoon Park makes Sienna, Collateral and Solan. Walk through a flooded concrete building to see them.",
  hall: ["Lajoon", "Park"],
  hallPicture: "A dark concrete hall under a thin layer of water. Stairs run along its floor, walls and ceiling, and a white figure made of letters walks along one of the walls.",
  siennaPicture: "A concrete room under warm string lights. In its floor lies a round black pool that is a giant record, and a white figure crosses it on the tonearm.",
  collateralPicture: "A chessboard as big as a city, drowned in black water, with rain falling on it indoors. Giant concrete robots stand on either side, one side lit cyan and the other red.",
  solanPicture: "A dark sea inside a concrete hall, with a round opening in the far wall for a moon. Airmail letters circle it, and a white figure sails towards it in a paper boat.",
  doorPicture: "A concrete room full of black water. A narrow bridge leads to a square passage that turns as it goes, with a white light at its end.",
  walkers: "A figure made of letters walks over the name, as if it were one last staircase.",
  skip: "Skip to the projects",
  projects: "Projects",
  code: "Code",
  pause: "Pause motion",
  play: "Play motion",
  sound: "Sound",
  mute: "Mute",
} as const;

/** The three projects. `lines` is how the one line is broken where it's painted. */
export const PROJECTS = {
  sienna: { name: "Sienna", lines: ["YouTube Music, inside a", "hand-painted 3D record shop."], note: "Unofficial, not affiliated with YouTube or Google.", links: ["sienna.lajoonpark.com", "github.com/lajoonpark/Sienna"] },
  collateral: { name: "Collateral", lines: ["Chess where the board is a city", "and the pieces are giant robots."] },
  solan: { name: "Solan", lines: ["Email on your iPhone, as letters", "over a painted sea."], note: "Coming to the App Store" },
} as const;
