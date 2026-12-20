/** STYLE.md palette as hex numbers. Procedural factories take colours ONLY from here. */
export const PAL = {
  // Night
  nightNavy: 0x0f1630, deepBlue: 0x1e2a55, duskBlue: 0x2e3f78, moonBlue: 0x8fa8d8, snowShadow: 0xb9c8e8, snow: 0xe8f0ff,
  // Warmth
  amber: 0xffb547, fireOrange: 0xff7a2f, gold: 0xf2c94c, goldShade: 0xcfa632, kraft: 0xc9a06a, kraftShade: 0x8a6a3e,
  wood: 0x7a4a2c, woodDark: 0x5a361f, cocoa: 0x3a2a1a,
  // Festive & cast
  santaRed: 0xd6342e, redLit: 0xe8574f, redShade: 0xa8282a, deepRed: 0x8e1f23, pine: 0x1f5e43, pineMid: 0x2b7a56,
  holly: 0x3f9c5a, beard: 0xf7f3ea, skin: 0xf2b48c, skinShade: 0xd99a73, skinKerala: 0xb87a50,
  // Danger & G.A.S.T.
  dangerCyan: 0x9ff3ff, gastGrey: 0x5b6272, gastGreyShade: 0x474d5c, gastDark: 0x343946, gastYellow: 0xf5d90a,
  gastYellowShade: 0xa89400, ink: 0x23202b, paper: 0xf3f0e6, metal: 0x8a90a0, outline: 0x0a0e20,
  // R1
  ice: 0xbfe3f2, brick: 0xa8452e, brickShade: 0x7e3322, timber: 0xdcc9a2, timberShade: 0xb39c74,
  // R2
  neonViolet: 0x8a5cff, neonPink: 0xff4fa3, sodium: 0xffa15c, concrete: 0x4a4f63,
  // R3
  palm: 0x2e8b57, palmShade: 0x246e45, magenta: 0xe0468c, magentaShade: 0xb8336f, lanternCyan: 0x3fd0d4,
  tealNight: 0x10302f, laterite: 0xb5562e, lateriteShade: 0x8e3f20, kasavu: 0xf4ebd6, kasavuShade: 0xdccfb2,
  keralaWall: 0xe8d6b5, keralaWallShade: 0xc8b48f, palmTrunk: 0x2e2a1f,
  // R4
  workshop: 0xa0673a, peppermint: 0xf08aa8,
  // Krampus
  krampusFur: 0x5a3a28, krampusFurShade: 0x472c1e, krampusBody: 0x3a2e33, krampusBodyShade: 0x2a2126, horn: 0xe8dcc4,
} as const;

export type PalName = keyof typeof PAL;
