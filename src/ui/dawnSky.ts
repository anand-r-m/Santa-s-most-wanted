/** The dawn summary's backdrop (board 24): a night sky that turns to sunrise over a snowy village, the sleigh flying off. Pure SVG + CSS. */
const HOUSE = (x: number, y: number, w: number) =>
  `<g transform="translate(${x},${y})"><polygon points="0,${w * 0.45} ${w / 2},${w * 0.2} ${w},${w * 0.45}" fill="#B39C74"/><rect y="${w * 0.45}" width="${w}" height="${w * 0.5}" fill="#DCC9A2"/><polygon points="0,${w * 0.45} ${w / 2},${w * 0.18} ${w},${w * 0.45}" fill="#A8452E"/><polygon points="${w * 0.04},${w * 0.4} ${w / 2},${w * 0.17} ${w * 0.96},${w * 0.4}" fill="#E8F0FF" opacity=".9"/><rect x="${w * 0.2}" y="${w * 0.6}" width="${w * 0.17}" height="${w * 0.17}" fill="#FFB547"/><rect x="${w * 0.62}" y="${w * 0.6}" width="${w * 0.17}" height="${w * 0.17}" fill="#FFB547"/></g>`;
const PINE = (x: number, y: number, s: number) =>
  `<g transform="translate(${x},${y}) scale(${s})"><polygon points="20,4 34,34 6,34" fill="#2B7A56"/><polygon points="20,18 38,52 2,52" fill="#1F5E43"/><rect x="18" y="52" width="4" height="8" fill="#5A361F"/></g>`;

export function dawnSkySvg(): string {
  return `<svg class="dawn-svg" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs>
<linearGradient id="dsNight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0F1630"/><stop offset="1" stop-color="#2E3F78"/></linearGradient>
<linearGradient id="dsDawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E2A55"/><stop offset=".45" stop-color="#8E4A8A"/><stop offset=".72" stop-color="#E0468C"/><stop offset="1" stop-color="#FFB547"/></linearGradient>
</defs>
<rect width="1280" height="720" fill="url(#dsNight)"/>
<rect class="ds-dawn" width="1280" height="720" fill="url(#dsDawn)"/>
<g class="ds-stars" fill="#E8F0FF"><circle cx="90" cy="80" r="2"/><circle cx="300" cy="140" r="2"/><circle cx="520" cy="60" r="2"/><circle cx="1180" cy="90" r="2"/><circle cx="1020" cy="200" r="2"/></g>
<g class="ds-sun"><circle cx="900" cy="560" r="180" fill="#FFB547" opacity=".25"/><circle cx="900" cy="560" r="110" fill="#FFB547"/></g>
<g class="ds-sleigh"><g transform="rotate(-10)"><path d="M-40,8 Q-46,26 -24,30 L34,30 Q48,26 40,8 Z" fill="#D6342E"/><path d="M-24,8 L30,8 L36,-10 L-18,-10 Z" fill="#A8282A"/><circle cx="-4" cy="-22" r="10" fill="#D6342E"/><path d="M-46,38 Q0,44 50,38" stroke="#F2C94C" stroke-width="5" fill="none"/><path d="M44,0 L90,-16 M56,10 L100,-6" stroke="#7A4A2C" stroke-width="5"/></g></g>
<rect y="560" width="1280" height="160" fill="#E8F0FF"/><rect y="560" width="1280" height="40" fill="#F7DB7A" opacity=".35"/>
${HOUSE(40, 440, 250)}${HOUSE(310, 480, 210)}${HOUSE(1050, 460, 230)}${PINE(560, 500, 1.7)}${PINE(1000, 520, 1.4)}${PINE(760, 540, 1.2)}
<rect width="1280" height="720" fill="#FFB547" opacity=".06"/>
</svg>`;
}
