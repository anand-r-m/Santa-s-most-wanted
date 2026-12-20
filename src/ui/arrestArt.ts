/** Santa's mugshot (height chart + placard), vector art from board 23. Placard lines are data. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const MUGSHOT_SVG = (line1: string, line2: string): string => `
<svg viewBox="0 0 200 220" role="img" aria-label="Santa mugshot holding a placard">
<defs><symbol id="arrest-ms" viewBox="0 0 140 220">
<polygon points="22,118 40,104 58,112 56,152 30,158 16,138" fill="#C9A06A"/><polygon points="40,104 58,112 56,152 42,150" fill="#A9824F"/>
<polygon points="44,196 66,196 66,210 40,210" fill="#23202B"/><polygon points="74,196 96,196 100,210 74,210" fill="#23202B"/><rect x="50" y="182" width="16" height="16" fill="#8E1F23"/><rect x="74" y="182" width="16" height="16" fill="#8E1F23"/>
<polygon points="70,128 52,128 40,140 36,170 44,188 70,188" fill="#D6342E"/><polygon points="70,128 88,128 100,140 104,170 96,188 70,188" fill="#A8282A"/><polygon points="66,128 74,128 74,188 66,188" fill="#F7F3EA"/><rect x="37" y="164" width="66" height="9" fill="#23202B"/><rect x="63" y="162" width="14" height="13" fill="#F2C94C"/>
<polygon points="42,138 30,150 28,166 38,168 44,152" fill="#D6342E"/><circle cx="31" cy="170" r="7" fill="#23202B"/><polygon points="98,138 108,148 110,164 102,166 96,152" fill="#A8282A"/><circle cx="108" cy="168" r="7" fill="#23202B"/>
<path d="M110,190 L110,128 Q110,116 120,116 Q128,116 128,126" fill="none" stroke="#F7F3EA" stroke-width="6" stroke-linecap="round"/><path d="M110,190 L110,128 Q110,116 120,116 Q128,116 128,126" fill="none" stroke="#D6342E" stroke-width="6" stroke-dasharray="6 6"/>
<polygon points="54,98 86,98 94,112 88,126 52,126 46,112" fill="#F2B48C"/><polygon points="44,110 52,126 58,136 70,142 82,136 88,126 96,110 86,118 70,122 54,118" fill="#F7F3EA"/><rect x="60" y="104" width="5" height="6" fill="#23202B"/><rect x="75" y="104" width="5" height="6" fill="#23202B"/><circle cx="70" cy="112" r="3.5" fill="#E88A73"/>
<polygon points="50,98 56,78 74,70 92,82 90,98" fill="#D6342E"/><polygon points="90,82 104,88 100,96 90,94" fill="#A8282A"/><circle cx="104" cy="94" r="6" fill="#F7F3EA"/><polygon points="46,94 94,94 94,103 46,103" fill="#F7F3EA"/>
</symbol></defs><rect width="200" height="220" fill="#8FA8D8"/>
<g stroke="#5B6272" stroke-width="1.5"><line x1="0" y1="40" x2="200" y2="40"/><line x1="0" y1="80" x2="200" y2="80"/><line x1="0" y1="120" x2="200" y2="120"/><line x1="0" y1="160" x2="200" y2="160"/></g>
<g font-family="Courier Prime,monospace" font-size="10" fill="#343946"><text x="4" y="37">6ft</text><text x="4" y="77">5ft</text><text x="4" y="117">4ft</text><text x="4" y="157">3ft</text></g>
<use href="#arrest-ms" x="20" y="-40" width="160" height="251"/>
<rect x="40" y="150" width="120" height="56" fill="#23202B"/>
<text x="100" y="172" text-anchor="middle" font-family="Courier Prime,monospace" font-weight="700" font-size="13" fill="#F3F0E6">${esc(line1)}</text>
<text x="100" y="194" text-anchor="middle" font-family="Courier Prime,monospace" font-weight="700" font-size="13" fill="#F3F0E6">${esc(line2)}</text>
</svg>`;
