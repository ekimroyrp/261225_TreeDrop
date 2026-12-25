# 261225_TreeDrop

TreeDrop is a browser time trial inside a decorated Christmas tree. Drop from a branch as a glass ornament, weave through tunnels of pine branches, dodge gingerbread men and race down a spiraling ribbon to a gift box.

## Features

- A 2–3 minute course with four vertical loops, rolling hills and 15 single-ornament stretches.
- Nine gaps with upward-curving takeoffs and four green launch ramps that send you through shortcut rings.
- A glossy red ornament with the same textured gold logo on both sides.
- Thirteen passages through the tree, including two before the first loop and sweeping turns around the trunk.
- Eight glass bridges that collapse if you slow down and ten moving gingerbread men.
- Moonbeams, drifting dust and warm haze in a room with a flickering fireplace and a reading nook.
- Depth of field follows the ornament and keeps the track ahead in focus.
- A starry sky with a cratered moon, moving clouds and snow falling over a mountain forest.
- An original instrumental score, *Through the Boughs*, with celesta, bells and strings.
- A chase camera that goes upside down, a cinematic opening and glass that shatters on impact.
- Checkpoint retries and personal bests saved in the current browser.
- Adaptive quality targeting 60 FPS with Three.js WebGPU and a WebGL 2 fallback.

## Getting started

Use Node.js 22.12 or newer. Install dependencies with `npm ci`, then run `npm run dev` and open [TreeDrop](http://localhost:5174/).

For a production build, run `npm run build`. Serve the contents of `dist` over HTTPS for phones and desktops. To preview it on a trusted local network, run `npm run preview -- --host` and open the printed network link on a device on the same network. Plain HTTP on a network address can limit the browser to WebGL 2.

Run `npm test` to check the course, jumps, controls and timing. Add `?backend=webgl` to the game URL to test the fallback.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or left / right | Drag left / right |
| Accelerate | W or up | Push up |
| Brake | S or down | Pull down |
| Jump | Space | Jump button |
| Pause | Esc or P | Pause button |
| Skip the intro or a crash once Skip appears | Space | Skip button |

The ball coasts on its own. Press Space or tap Jump at the arrows as the track curls up before a gap. Each press launches the ornament immediately. You can steer back over a rail in midair. Hold the brake during a jump to slow down on landing. Wait until you land to jump again.

Steer onto a green ramp on the right to launch through a gold ring automatically and take a shortcut. Stay in the middle to follow the main track. Dodge or jump over moving gingerbread men. Glass panels start cracking on contact. Keep rolling at cruising speed or jump before the glass gives way beneath you. A fall keeps the time already spent racing and returns you to your last checkpoint. The crash sequence is untimed.

The speaker button mutes the music and sound effects together. The game remembers your choice in the current browser.

## Artwork

The title screen uses [a generated background](public/title.png). Three.js renders the ride, lighting and camera sequences in real time. Fonts are Cormorant Garamond and Manrope from Fontsource.

<details>
<summary>Title artwork prompts · built-in image generator</summary>

Use case: photorealistic-natural. Create a single gorgeous 16:9 widescreen cinematic key art BACKGROUND for the main menu of a premium holiday racing video game. ABSOLUTELY NO WORDS no lettering no logos no graphics, no humans. The image is an ultra-real, sumptuous macro photograph inside a decorated Christmas tree at night. Carefully art directed composition with a single large jewel-like glossy Ferrari red spherical blown glass Christmas bauble, perfectly round, suspended on a fine gold string with an ornate intricate gold metallic cap and a tiny delicate gold glitter snowflake motif on one side, otherwise smooth lustrous ruby reflective red, enveloped in crisp glints and golden reflections of fairy lights. It is the hero and the focal point, located on the RIGHT THIRD of the picture, centered at 72 percent width and 46 percent height; its diameter about 39% of image height. A graceful miniature toy racing slide track of polished champagne gold curves in a broad dramatic swooping S bend from the lower right corner very close up under the hanging bauble and back behind it spiraling through evergreen branches on the right. Thin raised gilded rails and red/white candy stripes along its raised edges, softly glowing warm bulbs along it. Gorgeous deep emerald fir boughs with detailed needles, a few much smaller gold ornaments further back, many defocused amber bokeh fairy lights and tiny particles of gold dust. Strong cinematic chiaroscuro depth, moody rich velvety shadows, warm golden rim light, delicate glints like an expensive Christmas advert shot on a real lens. IMPORTANT the entire left 44 percent must be very dark forest green soft shadowy out-of-focus evergreen with minimal sparse very dim specks of bokeh only, clean negative space for a future title. Scene flows across the whole image, immersive, no frame, no text, no typography or UI, no split screen. 2048x1152.

The second pass used the [supplied ornament mark](public/ornament-mark.jpg) as its reference.

Use case: precise-object-edit. Image 1 is the 16:9 landscape game menu background to edit. Image 2 is the customer's exact graphic to apply. Make one small change ONLY to the red glass ornament on the right of image 1. Remove the gold snowflake completely. In its place, put the exact geometric symbol from image 2, tastefully centered on the front of the glossy red bauble, in fine sparkling champagne-gold metallic leaf directly on the curved glass. Size of the motif: about 36 percent of the ornament diameter in width, 42 percent in height. The white areas of image 2 are the gold foil and the black areas are transparent, letting the ruby red glass show through fully. Faithfully preserve the two distinct rounded geometric shapes and their relative positions: upper-left hexagonal ring with solid left face and open right face, lower-right hexagonal ring with solid top face and open lower faces, slightly separated by a red glass gap. Do not rotate, mirror or change the design. No black square. Preserve everything else from image 1 precisely, including the ball's size, position, reflections, the fine illuminated curving track, beautiful dark green shadows on the left, exact photographic composition and widescreen aspect ratio and full frame. No words, no added type, no UI.

</details>
