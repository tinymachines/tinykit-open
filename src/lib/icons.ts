// The kit's control icons: each a 24 by 24 inline SVG drawn only in currentColor, so a MacroGroup slot or a
// ControlDeck gives it the button's ink in every theme. Made to read at 22 px over a camera's picture: 2 px round
// strokes inside a 2-unit margin, a filled accent no more than about 2 units across. A Macro's `icon` takes one as it
// is (lib/macros iconMarkup checks it); an app keeps the icons only it has beside its macros.
const A = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
/** an icon from its body, in the kit's frame: 24 viewBox, 2 px round strokes, currentColor */
export const svgIcon = (body: string) => `<svg ${A}>${body}</svg>`;
const DOT = 'fill="currentColor" stroke="none"';

export const ICONS = {
  // a camera: the body, the bump, a lens ring with a dot at its centre
  capture: svgIcon(`<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8 7l1.5-2.5h5L16 7"/><circle cx="12" cy="13.5" r="3.4"/><circle cx="12" cy="13.5" r="1.3" ${DOT}/>`),
  // a lens with a heavy plus; zoom-out the same lens with only the bar
  "zoom-in": svgIcon(`<circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5" stroke-width="3"/><path d="M10.5 7.6v5.8M7.6 10.5h5.8" stroke-width="2.4"/>`),
  "zoom-out": svgIcon(`<circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5" stroke-width="3"/><path d="M7.6 10.5h5.8" stroke-width="2.4"/>`),
  // a spirit level: a thin vial, two marks, the bubble between them, the base under it
  level: svgIcon(`<rect x="3" y="6.5" width="18" height="7" rx="3.5"/><path d="M8.8 6.5v7M15.2 6.5v7M5 18h14"/><circle cx="12" cy="10" r="1.6" ${DOT}/>`),
  // a label on a leader from a point
  labels: svgIcon(`<rect x="8.5" y="3.5" width="13" height="8.5" rx="2"/><path d="M11.5 7.75h7M7.2 17.2l3-5.2"/><circle cx="5.6" cy="18.8" r="2.1" ${DOT}/>`),
  pin: svgIcon(`<path d="M12 21.5s-6.5-6-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.5-6.5 11.5-6.5 11.5z"/><circle cx="12" cy="10" r="2.4" ${DOT}/>`),
  // turning back: an arc with a filled head, the view's centre in it
  reset: svgIcon(`<path d="M4 12a8 8 0 1 0 3.2-6.4"/><path d="M4.6 7.6L6 3.1l3.6 3.9z" fill="currentColor" stroke-width="1.2"/><circle cx="12" cy="12" r="1.8" ${DOT}/>`),
  // corners turned inward: out of full screen
  leave: svgIcon(`<path d="M9 3.5v5H3.5M15 3.5v5h5.5M9 20.5v-5H3.5M15 20.5v-5h5.5"/>`),
  more: svgIcon(`<circle cx="5" cy="12" r="2.1" ${DOT}/><circle cx="12" cy="12" r="2.1" ${DOT}/><circle cx="19" cy="12" r="2.1" ${DOT}/>`),
  // an i in a ring: the words about the view
  read: svgIcon(`<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6" stroke-width="2.6"/><circle cx="12" cy="7.6" r="1.5" ${DOT}/>`),
  // three sliders: setting the slots
  sliders: svgIcon(`<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" stroke-width="2.2"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>`),
  // kit, from an app's action buttons. Home, share, search and music are SVG Repo's "Forge Line Interface Icons" by
  // theforgesmith (svgrepo.com/show/447663, 447786, 447779 and 447716), under SVG Repo's PD licence (CC0 1.0: shared
  // and changed freely, no credit needed; read). Their shapes as they were, drawn at 64 and set here in the kit's frame
  // (scaled to 24, the stroke 2). a house: the roof's two slopes, the walls, the door's opening at the foot
  home: svgIcon(`<path d="M19.35 9.45 12.45 4.28a.75 .75 0 0 0-.9 0L4.65 9.45a.75 .75 0 0 0-.3 .6V20.04a.75 .75 0 0 0 .75 .75H9.38a.75 .75 0 0 0 .75-.75V16.88a.75 .75 0 0 1 .75-.75h2.63a.75 .75 0 0 1 .75 .75v3.17a.75 .75 0 0 0 .75 .75H18.9a.75 .75 0 0 0 .75-.75V10.05A.75 .75 0 0 0 19.35 9.45Z"/>`),
  // three nodes, one at the left joined to two at the right
  share: svgIcon(`<ellipse cx="17.06" cy="5.57" rx="2.44" ry="2.39"/><ellipse cx="6.94" cy="12" rx="2.44" ry="2.31"/><ellipse cx="17.06" cy="18.43" rx="2.44" ry="2.39"/><line x1="8.96" y1="10.71" x2="15.02" y2="6.87"/><line x1="8.96" y1="13.29" x2="15.02" y2="17.13"/>`),
  // a lens and its handle
  search: svgIcon(`<circle cx="10.24" cy="9.65" r="6.79"/><line x1="14.84" y1="14.64" x2="21.05" y2="21.38"/>`),
  // two notes on a beam
  music: svgIcon(`<polyline points="19.39 14.36 19.39 2.52 8.51 6.57 8.51 19.37"/><circle cx="6.19" cy="19.4" r="2.33"/><circle cx="17.06" cy="13.89" r="2.33"/><line x1="8.51" y1="10.04" x2="19.39" y2="5.92"/>`),
  // a radio tower, drawn by hand in an app in the same frame (no set had a tower, a mast or an aerial): a mast of two
  // legs and a brace, the aerial's tip, two waves going out at each side
  tower: svgIcon(`<circle cx="12" cy="7.5" r=".6" fill="currentColor"/><polyline points="7.88 21.75 12 10.5 16.13 21.75"/><line x1="9.71" y1="16.88" x2="14.29" y2="16.88"/><path d="M9.08 10.42a4.13 4.13 0 0 1 0-5.83"/><path d="M14.92 4.58a4.13 4.13 0 0 1 0 5.84"/><path d="M6.43 13.07a7.88 7.88 0 0 1 0-11.14"/><path d="M17.57 1.93a7.88 7.88 0 0 1 0 11.14"/>`),
} as const;
export type IconName = keyof typeof ICONS;
