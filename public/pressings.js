// Whole-mix looks. A pressing swaps the palette, the headline type and the paper.
// The app, the saved pictures and the profile cards all follow it.
export const pressings = {
  original: {name: 'Original', art: 'none', head: 'Space, sans-serif', weight: '700', upper: false,
    inks: {ink: '#19171d', paper: '#f7f6f0', lav: '#c8b7fa', lime: '#ddf681', orange: '#ff8b6a', cream: '#f7ebcc'}},
  seventies: {name: '’70s vinyl', art: 'sepia(.65) saturate(1.5) hue-rotate(-12deg)', head: 'Georgia, "Noto Serif", serif', weight: 'italic 700', upper: false,
    inks: {ink: '#3b2314', paper: '#f6ead0', lav: '#e5a24a', lime: '#f2c95c', orange: '#d9663f', cream: '#ecd8ac'}},
  cassette: {name: '’80s tape', art: 'hue-rotate(285deg) saturate(1.35)', head: 'Plex, monospace', weight: '700', upper: true,
    inks: {ink: '#17132f', paper: '#eef0ff', lav: '#ff8ad0', lime: '#58eadb', orange: '#ffd447', cream: '#c6b5ff'}},
  zine: {name: 'Photocopy', art: 'grayscale(1) contrast(1.9) brightness(1.05)', head: '"Roboto Condensed", "Arial Narrow", Space, sans-serif', weight: '900', upper: true,
    inks: {ink: '#111111', paper: '#f4f4ee', lav: '#d8d8d0', lime: '#e8ff47', orange: '#ff5aa5', cream: '#e9e7dc'}},
};
export const pressingId = value => Object.hasOwn(pressings, value) ? value : 'original';
