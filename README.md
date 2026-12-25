# Jigsaw Haven

A cross-platform jigsaw puzzle game for large puzzles (100 to 3000 pieces). It is an installable web app (PWA): one codebase runs on Windows, macOS, Linux, iPad/iPhone and Android, and works offline once installed. It has no dependencies and no build step.

**Play online:** https://simina.github.io/jigsaw-haven/

## Run it

```powershell
node server.js
```

Open http://localhost:5173. To play on a phone or tablet on the same Wi-Fi:

```powershell
node server.js --lan
```

Then open the printed `http://192.168.x.x:5173` address on the device.

**Install as an app:** in Chrome or Edge, click the install icon in the address bar. On iPad/iPhone (Safari), tap Share → *Add to Home Screen*. On Android (Chrome), tap ⋮ → *Install app*.
Note: browsers only allow installing and offline use over `https://` or `localhost`. To use it on other devices permanently, host the folder on any static host (GitHub Pages, Netlify, Cloudflare Pages).

## Features
- 11 original pictures, painted in code at 4200×3000 so they stay sharp up close:
  - **Nature:** Alpine Lake, Enchanted Forest, Northern Lights, Autumn Valley, Lavender Fields, Seaside Lighthouse
  - **Kids & Stories:** Whisperwood Picnic (fox, owl, bunnies, hedgehog), Friendly Dragon's Castle, Space Explorers, Under the Sea Party, Sunny Farmyard
- **Photos:** 145 real photos: natural landscapes (mountains, lakes, waterfalls, rivers, coasts, glaciers, volcanoes, canyons, deserts) plus colourful seaside villages (Cinque Terre, Positano, Portofino) and Mount Athos, loaded at up to 3840 px from Wikimedia Commons and Pexels. Each photo's author and licence are shown in the game, with a link to its source page. A photo needs an internet connection the first time; after that it's cached for offline play.
- **My Images:** import your own photos (stored on the device). Use images 4000 px or wider for 1000+ pieces.
- Classic knob-and-socket piece shapes with embossed edges, pieces scattered around the board like a real table.
- Pieces snap together and lock onto the board when they are in the right place.
- Tools: zoom and pan (mouse wheel, trackpad, pinch), **Edges** (show edge pieces only), **Sort** (edge pieces nearest the board; once half the puzzle is placed, loose pieces gather next to the remaining gaps in random order), **Select** (drag a box around loose pieces, then drag one of them to move them all; on a computer Shift+drag works anytime), **Ghost** (faint picture on the board), **Picture** (movable reference picture), table colours, full screen.
- Progress auto-saves, so you can continue any puzzle later. There is also a timer and a completion celebration.

- Pieces that click into place flash and sparkle, with a click sound (a soft chime when they lock onto the board). Sound can be muted.

Keyboard shortcuts: `+`/`-` zoom, `F` fit, `E` edges, `T` sort, `G` ghost, `P` reference picture, `S` select mode, `Esc` clear selection, `M` sound on/off. Shift+drag on the table draws a selection box.

`tools/photo-picks.html` is a gallery of free-licensed natural landscape photos (Wikimedia Commons featured pictures) with attribution details.

## Files
| File | Purpose |
|---|---|
| `js/engine.js` | Piece cutting, rendering, drag/snap, zoom/pan, save state |
| `js/art.js` | Procedural artwork (all scenes and characters) |
| `js/app.js` | Gallery, setup dialog, toolbar, persistence |
| `js/photos.js` | Photo collection: file names, sizes, authors, licences (generated from `tools/photo-picks.html`) |
| `sw.js`, `manifest.webmanifest` | Offline support and install |

## Photo credits
The photos are not part of this repository. They are loaded directly from Wikimedia Commons and Pexels and remain under their own licences (mostly CC BY-SA, some CC BY, CC0 or public domain; Pexels photos under the Pexels License). Author, licence and source link are shown for each photo in the game and in `tools/photo-picks.html`.

## Ideas for later
- Store apps: wrap the same code with Capacitor (iOS/Android) or Tauri (desktop).
- Add licensed photo packs (e.g. from Unsplash or Pexels) to the gallery.
- Optional piece rotation for an expert mode.
