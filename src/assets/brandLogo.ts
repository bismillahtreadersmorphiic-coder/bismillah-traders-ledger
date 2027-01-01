// Official Bismillah Traders BT monogram vector emblem styled directly after the owner's uploaded logo.
// Rendered as crisp SVG data URL so it binds cleanly onto dark navy UI, ivory cards, and off-screen HTML5 Canvas .img receipts.
// Admin can upload the original PNG/JPG logo anytime inside Tab 10 (Branding & Settings) to replace this across every surface.

const BT_LOGO_SVG_DARK_SAFE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 420" width="420" height="420">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FAF6EE"/>
      <stop offset="100%" stop-color="#EFE7D6"/>
    </linearGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B88924"/>
      <stop offset="45%" stop-color="#F1CF73"/>
      <stop offset="75%" stop-color="#C99A2E"/>
      <stop offset="100%" stop-color="#8B6514"/>
    </linearGradient>
    <linearGradient id="ink" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#221A10"/>
      <stop offset="100%" stop-color="#090704"/>
    </linearGradient>
  </defs>
  <rect width="420" height="420" rx="28" fill="url(#bg)"/>
  <rect x="10" y="10" width="400" height="400" rx="22" fill="none" stroke="url(#gold)" stroke-width="2" stroke-opacity="0.55"/>

  <!-- Circular frame arcs -->
  <path d="M126 150 A90 90 0 0 1 268 74" fill="none" stroke="url(#gold)" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M294 128 A90 90 0 0 1 258 214" fill="none" stroke="url(#gold)" stroke-width="2" stroke-linecap="round"/>
  <path d="M142 206 A90 90 0 0 0 248 228" fill="none" stroke="url(#gold)" stroke-width="2" stroke-linecap="round"/>

  <!-- B Monogram -->
  <text x="148" y="198" font-family="Georgia, 'Times New Roman', serif" font-size="148" font-weight="700" fill="url(#ink)" stroke="url(#gold)" stroke-width="2.6">B</text>
  <!-- T Monogram -->
  <text x="226" y="218" font-family="Georgia, 'Times New Roman', serif" font-size="122" font-weight="700" fill="url(#ink)" stroke="url(#gold)" stroke-width="2.4">T</text>

  <!-- Sewing Needle & Thread above T -->
  <g transform="translate(274,72) rotate(32)">
    <path d="M0 0 L4 54 L0 64 L-4 54 Z" fill="url(#gold)" stroke="#6B4C0E" stroke-width="0.6"/>
    <ellipse cx="0" cy="14" rx="1.6" ry="5" fill="#FAF6EE"/>
  </g>
  <path d="M276 80 C306 82, 314 114, 274 118 C258 120, 250 128, 248 134" fill="none" stroke="url(#gold)" stroke-width="2.2" stroke-linecap="round"/>

  <!-- Flowing Gold Ribbon across B & T -->
  <path d="M126 192 C110 176, 130 144, 168 148 C196 150, 224 176, 256 184 C232 190, 206 184, 184 166 C160 148, 140 156, 136 178 C134 186, 132 190, 126 192 Z" fill="url(#gold)"/>
  <path d="M138 156 C168 142, 206 164, 244 180" fill="none" stroke="#FFF2C2" stroke-width="1.3" stroke-linecap="round"/>

  <!-- Wordmark -->
  <text x="210" y="286" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="48" font-weight="700" letter-spacing="2" fill="url(#ink)" stroke="url(#gold)" stroke-width="0.9">BISMILLAH</text>
  <line x1="62" y1="312" x2="132" y2="312" stroke="url(#gold)" stroke-width="1.6"/>
  <text x="210" y="319" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="600" letter-spacing="7" fill="url(#gold)">TRADERS</text>
  <line x1="288" y1="312" x2="358" y2="312" stroke="url(#gold)" stroke-width="1.6"/>

  <!-- Tagline -->
  <text x="210" y="352" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="18.5" fill="#1F1912">The Name Behind Every Perfect Detail.</text>

  <!-- Bottom Diamond Flourish -->
  <line x1="114" y1="378" x2="192" y2="378" stroke="url(#gold)" stroke-width="1.4"/>
  <path d="M210 368 L214 374 L220 378 L214 382 L210 388 L206 382 L200 378 L206 374 Z" fill="url(#gold)"/>
  <line x1="228" y1="378" x2="306" y2="378" stroke="url(#gold)" stroke-width="1.4"/>
</svg>`;

export const DEFAULT_BRAND_LOGO_DATA_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  BT_LOGO_SVG_DARK_SAFE
)}`;

export const DEFAULT_BANNER_IMAGE_URL = '/src/assets/images/shop_banner_backdrop_1798796098321.jpg';
export const VIP_CREST_IMAGE_URL = '/src/assets/images/vip_crest_seal_1798796098660.jpg';
