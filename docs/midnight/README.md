# Jma3a game visual reference

**Splat Midnight sets the minimum quality for future Jma3a games.** The player approved this look in a running mobile game on 15 December 2026. A different game can use different colors, characters and settings. Keep the same care in the world, the physics, the reactions and the controls.

These frames come from the live Three.js scene at 390 × 844 and 844 × 390 CSS pixels. The Next.js development badge is hidden.

<img src="./arrival.png" width="300" alt="A small astronaut cat on a roof with the full moon and a floating jellyfish"> <img src="./splash.png" width="300" alt="Paint droplets, an impact callout and both teams during play">

![In-game view in landscape](./landscape.png)

## What to carry forward

- **Compose the playable view.** At spawn, an expressive character fills the foreground. A rival and a glowing paint pot show what to do next. The moon and the city give the rooftop depth. The same world stays visible as the camera moves behind the player.
- **Let the materials react to the scene.** The visor reflects the lights. Paint changes the gloss and color of the floor. Warm lamps, wet tiles and moving jellyfish read differently even on a small display.
- **Make actions easy to follow.** A paint hit produces droplets, an expanding ring, a brief change in camera motion, sound and a tumbling rival. Touching down with a splash changes the score and the surface you move on.
- **Give characters personality.** Blinks, a swaying scarf, a squash on landing and an exaggerated tumble make the players recognizable at a distance. Keep team colors visible through the action.
- **Design for two thumbs.** The left thumb moves. The right can tap a target, drag the camera or hold paint while turning. Leave the center unobstructed, respect safe areas and keep the score readable against both team colors.

## How to check a new scene

Play through the opening, a busy impact and a rematch. Compare ordinary gameplay at phone size with these captures. Check both orientations and simultaneous touches. Check that graphics recovery preserves the current round. Validate performance on a physical phone before making device-specific claims.

## Running this reference

Run `pnpm dev -p 3188` and open [the local scene](http://localhost:3188/midnight). This is one 60-second round with one human and three bots. The existing live Splat game and its rooms remain separate.

- [Arena, reflections and lighting](../../app/midnight/roof.ts)
- [Character and material design](../../app/midnight/art.ts)
- [Movement, paint and scoring](../../app/midnight/match.ts)
- [Camera, sound and feedback](../../app/midnight/scene.ts)
- [Touch and HUD](../../app/midnight/page.tsx)
- [Tests](../../tests/midnight.test.ts)

The [skyline](../../public/midnight/horizon.webp) and [archway](../../public/midnight/arch.webp) are original generated textures. The characters, jellyfish, lighting, paint, droplets and reactions render in real time.
