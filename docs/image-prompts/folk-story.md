# Folk-story prompt guide

This guide gives the words that make an image tool draw in a timeless folk-story style: flat colour, bold outlines and pattern, so that Bible stories feel like a told tale rather than a photograph.

## 1. The look in one line

This style is inspired by the folk-story parable scenes, such as the two builders, in the animated film *The Miracle Maker* (2000). Use it as a mood, not a source to copy, and never name the film in a prompt.

Flat folk-art storybook pictures: bold even outlines, a few warm colours, landscape in stacked bands, and pattern in place of detail.

## 2. Base prompt

Copy this, then replace `[SCENE]`.

```text
Flat folk-art storybook illustration of [SCENE], bold even dark outlines, simple geometric shapes, flat colour with no gradients, limited palette of cobalt blue, saffron, ochre, olive green, terracotta and lime-white, landscape stacked in horizontal bands, crops and water shown with repeated pattern marks, small symbolic figures with simple oval faces, calm and timeless, 16:9
```

Leave out:

```text
photorealistic, 3D render, gradients, glossy, shading, cast shadows, anime, text, watermark, signature
```

## 3. Word bank

Take the words for each part of the prompt from this table.

| Part | Words that work | Words to avoid |
| :-- | :-- | :-- |
| Medium | flat folk-art storybook illustration, woodcut-style print, painted wooden toy look, naive art | photo, cinematic, realistic, digital painting |
| Line | bold even dark outlines, one line weight, rounded joins | sketchy, tapered, thin lines |
| Shape | simple geometric shapes, round hills, block houses with small arched doors | detailed, intricate, textured |
| Colour | flat colour, no gradients, five or six colours, one terracotta accent | gradient, glow, neon, pastel |
| Pattern | dashes for crops, small arches for grass, wavy lines for water, short strokes for rain | texture, noise, grain |
| Figures | small symbolic figures, simple oval faces, almond eyes, long straight nose, robes and headcloths | realistic faces, muscles, cartoon mascot |
| Depth | landscape stacked in horizontal bands, far hills higher up the picture | perspective, depth of field, bokeh |
| Mood | calm, timeless, gentle, told like a story | dramatic, dark, gritty |

## 4. Palette

Name the colours in the prompt by their plain names. Keep the hex codes for editing a picture after it is made.

| Colour | Hex | Use |
| :-- | :-- | :-- |
| Cobalt | `#1f7fc0` | Main colour: sky, robes, water |
| Flood turquoise | `#2fa6d9` | Shallow water, light sky |
| Storm slate | `#5b6fa8` | Storm sky, far hills |
| Saffron | `#f2c94c` | Sun, wheat, warm sky |
| Ochre | `#e2b45a` | Paths, sand, walls |
| Clay | `#c98a3c` | Roofs, pots, earth |
| Olive | `#8a9a3b` | Fields, trees |
| Terracotta | `#c8553a` | One accent in each picture |
| Lime-wash | `#f1eee2` | Walls, clouds, highlights |
| Warm skin | `#b9754a` | A middle skin tone; vary it for each person |
| Ink | `#2b2a33` | All outlines |

## 5. Scene rules

| Rule | Prompt words |
| :-- | :-- |
| Show weather by colour and pattern, never by shadow | "storm shown with slate sky and slanted rain strokes, no shadows" |
| Show motion by pose and pattern, like paper cut-outs | "figure mid-stride, arms out, wind lines around the cloak" |
| Keep the main figure large and in the centre band | "the sower large in the middle band, fields behind" |
| Use pattern borders when a picture needs a frame | "decorative terracotta border with white zigzag pattern" |
| Keep crowds small and readable | "a group of five figures" rather than "a crowd" |

## 6. Worked examples

| Story | `[SCENE]` text |
| :-- | :-- |
| The sower | a sower scattering seed across terraced fields, birds on the path, rocks and thorn bushes at the edges, a hill village behind |
| The lost sheep | a shepherd carrying a sheep on his shoulders down a hillside, ninety-nine sheep in a fold below |
| The good Samaritan | a traveller on a donkey stopping beside a hurt man on a rocky road, a priest walking away in the far band |
| The prodigal son | an old father running down a road toward a thin young man in rags, the family house and fields behind |
| The calming of the storm | a small fishing boat on patterned waves, men holding the mast, one figure standing with an arm raised |
| The mustard seed | a large tree full of birds growing from a small field, a farmer looking up at it |

## 7. Tips for each tool

| Tool | Tip |
| :-- | :-- |
| Midjourney | Add `--ar 16:9` and put the leave-out list after `--no`. Use `--style raw` to keep the flat look |
| ChatGPT or DALL·E | Write the prompt as plain sentences. End with "Flat colour only, no shading, no text" |
| Stable Diffusion or Flux | Put the leave-out list in the negative prompt field, if the model has one. Raise the weight of "flat colour" if shading comes back |
| Adobe Firefly | Set the content type to Art and turn the visual intensity down |

## 8. Checklist before use

1. The picture has flat colour with no gradients and no cast shadows.
2. All outlines are one dark colour and one weight.
3. It uses no more than six colours plus one terracotta accent.
4. The faces are simple, and skin tones vary.
5. It has no text, letters or watermark.
6. Its layout is new, not a shot from a film.
