# 261225_TreeDrop

TreeDrop is a Christmas time trial for desktop and mobile browsers. You play as a red glass ornament that drops from a branch near the top of the tree. Race down a winding track, jump through gold rings to take shortcuts and land on the gift box below. A clean run takes about 2–3 minutes.

## Features
- The track crosses the tree through 13 tunnels, climbs rolling hills and turns upside down in four vertical loops. Fifteen narrow stretches leave room for just one ornament.
- Nine gaps have curved takeoffs. Four green ramps launch you through hanging rings onto faster routes that rejoin the main track.
- Eight glass bridges crack as you roll across them. Keep moving or jump before the glass gives way. Dodge wrapped presents and ten gingerbread men that move across the wider turns.
- The opening shot zooms from the whole tree to the ornament. The chase camera follows you upside down through loops and, after a missed jump, pulls back to show the ornament shattering on impact.
- A fall returns you to your last checkpoint. The clock keeps your racing time and pauses during the crash and recovery. The finish screen shows your time, personal best, shortcuts and falls.
- Moonlight catches drifting dust, Christmas lights reflect in the ornament and snow falls outside the windows. An original score, *Through the Boughs*, pairs bells and celesta with strings.
- Three.js renders the course with WebGPU or WebGL 2 and adjusts the resolution to target 60 FPS. The browser saves your best time and sound preference locally.
- The [emblem](public/ornament-mark.jpg) appears in textured gold on both sides of the ornament and in the [title artwork](public/title.png). The interface uses Cormorant Garamond and Manrope from Fontsource.

<details>
<summary>Title artwork prompts · built-in image generator</summary>

Use case: photorealistic-natural. Create a single gorgeous 16:9 widescreen cinematic key art BACKGROUND for the main menu of a premium holiday racing video game. ABSOLUTELY NO WORDS no lettering no logos no graphics, no humans. The image is an ultra-real, sumptuous macro photograph inside a decorated Christmas tree at night. Carefully art directed composition with a single large jewel-like glossy Ferrari red spherical blown glass Christmas bauble, perfectly round, suspended on a fine gold string with an ornate intricate gold metallic cap and a tiny delicate gold glitter snowflake motif on one side, otherwise smooth lustrous ruby reflective red, enveloped in crisp glints and golden reflections of fairy lights. It is the hero and the focal point, located on the RIGHT THIRD of the picture, centered at 72 percent width and 46 percent height; its diameter about 39% of image height. A graceful miniature toy racing slide track of polished champagne gold curves in a broad dramatic swooping S bend from the lower right corner very close up under the hanging bauble and back behind it spiraling through evergreen branches on the right. Thin raised gilded rails and red/white candy stripes along its raised edges, softly glowing warm bulbs along it. Gorgeous deep emerald fir boughs with detailed needles, a few much smaller gold ornaments further back, many defocused amber bokeh fairy lights and tiny particles of gold dust. Strong cinematic chiaroscuro depth, moody rich velvety shadows, warm golden rim light, delicate glints like an expensive Christmas advert shot on a real lens. IMPORTANT the entire left 44 percent must be very dark forest green soft shadowy out-of-focus evergreen with minimal sparse very dim specks of bokeh only, clean negative space for a future title. Scene flows across the whole image, immersive, no frame, no text, no typography or UI, no split screen. 2048x1152.

The second pass used the [supplied ornament mark](public/ornament-mark.jpg) as its reference.

Use case: precise-object-edit. Image 1 is the 16:9 landscape game menu background to edit. Image 2 is the customer's exact graphic to apply. Make one small change ONLY to the red glass ornament on the right of image 1. Remove the gold snowflake completely. In its place, put the exact geometric symbol from image 2, tastefully centered on the front of the glossy red bauble, in fine sparkling champagne-gold metallic leaf directly on the curved glass. Size of the motif: about 36 percent of the ornament diameter in width, 42 percent in height. The white areas of image 2 are the gold foil and the black areas are transparent, letting the ruby red glass show through fully. Faithfully preserve the two distinct rounded geometric shapes and their relative positions: upper-left hexagonal ring with solid left face and open right face, lower-right hexagonal ring with solid top face and open lower faces, slightly separated by a red glass gap. Do not rotate, mirror or change the design. No black square. Preserve everything else from image 1 precisely, including the ball's size, position, reflections, the fine illuminated curving track, beautiful dark green shadows on the left, exact photographic composition and widescreen aspect ratio and full frame. No words, no added type, no UI.

</details>

## Getting Started
1. Install Node.js 22.12 or newer and run `npm ci` in the project folder.
2. Run `npm run dev` and open [TreeDrop on localhost](http://localhost:5174/).
3. Select **Play** to start a run. To test the fallback renderer, open [TreeDrop with WebGL 2](http://localhost:5174/?backend=webgl).
4. Run `npm test` to check course clearance, jump timing, shortcuts, glass bridges and checkpoint recovery.
5. Run `npm run build` to create the production site in `dist/`.

## Controls
- **Steer** with `A` / `D`, the left and right arrow keys or the touch stick. You can steer back over a rail before landing.
- **Accelerate** with `W`, the up arrow or a push up on the stick. Release to coast.
- **Brake** with `S`, the down arrow or a pull down on the stick. Hold the brake in midair to slow down on landing.
- **Jump** by pressing `Space` or tapping **Jump** at the arrows before a gap. The ornament launches on press. Wait for touchdown before jumping again. Jumps are disabled inside loops.
- **Take a shortcut** by steering onto a green ramp on the right. It launches you automatically. Stay in the middle to follow the main track.
- **Skip** the intro or a crash with `Space` or the **Skip** button once it appears.
- **Pause** with `Esc`, `P` or the pause button. Choose **Resume**, **Restart run** or **Main menu**.
- **Sound and display** controls let you mute music and effects together or toggle full screen where supported.

## Deployment
- **Local production preview** — Run `npm ci`, `npm run build` and `npm run preview`, then open the URL Vite prints. To test on a phone on the same network, use `npm run preview -- --host` and open the network URL.
- **Publish to GitHub Pages** — Use a temporary copy of `main` for the build and a separate checkout of `gh-pages` for publishing.
  1. In the temporary copy, create `public/env/` and `public/assets/`. From `public/`, move `title.png` and `ornament-mark.jpg` into `env/`, then move `ornament.svg` and `through-the-boughs.mp3` into `assets/`.
  2. Update the favicon and title preload in `index.html` to `/assets/ornament.svg` and `/env/title.png`. Replace every `/title.png` in `src/style.css` with `/env/title.png`.
  3. In `src/world.js`, pass `import.meta.env.BASE_URL + 'env/ornament-mark.jpg'` to `loadAsync()`. In `src/audio.js`, pass `import.meta.env.BASE_URL + 'assets/through-the-boughs.mp3'` to `new Audio()`. These two runtime paths need the base URL explicitly.
  4. Run `npm ci` and `npm run build -- --base=./`. Replace `index.html`, `assets/` and `env/` at the root of the `gh-pages` checkout with their counterparts from `dist/`. Keep `.gitignore` and `.nojekyll` at the root.
  5. Commit the updated bundle in the publishing checkout and run `git push origin gh-pages`. In **Settings → Pages**, select **Deploy from a branch**, `gh-pages` and `/ (root)`.
- **Live demo** — [Play TreeDrop on GitHub Pages](https://ekimroyrp.github.io/261225_TreeDrop/)
