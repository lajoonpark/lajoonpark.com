/** Every word on the site. */
export const WORDS = {
  name: "Lajoon Park",
  title: "Lajoon Park",
  description: "Lajoon Park makes Sienna, Collateral and Solan. Walk through a flooded concrete building to see them.",
  hall: ["Lajoon", "Park"],
  hallPicture: "A dark concrete hall under a thin layer of water. Stairs run along its floor, walls and ceiling, towards a lit opening at its end.",
  siennaPicture: "A concrete room under warm string lights. In its floor lies a round black pool that is a giant record, and its tonearm is a bridge across it.",
  collateralPicture: "A chessboard as big as a city, drowned in black water, with rain falling on it indoors. Giant concrete robots stand on either side, one side lit cyan and the other red.",
  solanPicture: "A dark sea inside a concrete hall, with a round opening in the far wall for a moon. Airmail letters circle it, and an empty paper boat sails towards it.",
  doorPicture: "A concrete room full of black water. A narrow bridge leads to a square passage that turns as it goes, with a white light at its end.",
  skip: "Skip to the projects",
  projects: "Projects",
  pause: "Pause motion",
  play: "Play motion",
  sound: "Sound",
  mute: "Mute",
} as const;

/** The three projects. `lines` and `note` are broken the way they're painted. */
export const PROJECTS = {
  sienna: { name: "Sienna", lines: ["YouTube Music, inside a", "hand-painted 3D record shop."], note: ["Unofficial, not affiliated", "with YouTube or Google."], links: ["sienna.lajoonpark.com", "github.com/lajoonpark/Sienna"] },
  collateral: { name: "Collateral", lines: ["Chess where the board is a city", "and the pieces are giant robots."] },
  solan: { name: "Solan", lines: ["Email on your iPhone, as letters", "over a painted sea."], note: ["Coming to the App Store"] },
} as const;
