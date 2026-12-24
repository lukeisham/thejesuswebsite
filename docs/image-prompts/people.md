# People pictures

This guide lets an AI write prompts for pictures of the people in the Gospels, and it keeps one look across all of them, whichever AI or session writes the next prompt.

## 1. Sample prompt

Mary, for Luke 1:27. The place comes from Luke 1:26.

```text
Historical illustration painted in gouache on board, in the manner of a mid-twentieth-century military and history book plate of a young Galilean woman: she is slight, with olive-brown skin, dark hair mostly covered by an undyed wool head covering, a long indigo tunic and an ochre sash, walking up a stony path into a courtyard and pausing with a calm, attentive face, with a clay water jar steadied on her hip. The courtyard of a modest stone house in a Galilean hill village, with a woven basket and a wooden spindle on a low bench beside the door, and terraced hills with olive trees beyond. Full figures, seen from slightly below eye level, main figure placed left of centre, wide 16:9 frame. The distance is painted small and hazy. Faces are individual and lifelike, with quiet dignity and honest feeling. Fine, exact brushwork on faces, hands, weave, leather and stone, with looser, softer paint in the distance, and no drawn outlines. Sun-bleached ochre, sandy stone, olive green and deep brown, with accents of indigo and rust red. Strong directional light with crisp shadows and warm reflected light, from a low morning sun on the right. Grounded and documentary, like a real moment observed. No halos, no text, no lettering, no border, no watermark, no medieval or European clothing, no glossy digital or fantasy look.
```

## 2. Style lock

These words are the look. The look is locked while no slot says NOT SET, and every prompt repeats these words exactly. The place, the action and the time of day are not part of the lock. They change with the passage (section 5.1).

| Slot | Fixed words |
| :-- | :-- |
| MEDIUM | Historical illustration painted in gouache on board, in the manner of a mid-twentieth-century military and history book plate |
| LINE | Fine, exact brushwork on faces, hands, weave, leather and stone, with looser, softer paint in the distance, and no drawn outlines |
| COLOURS | Sun-bleached ochre, sandy stone, olive green and deep brown, with accents of indigo and rust red |
| LIGHT | Strong directional light with crisp shadows and warm reflected light |
| FACES | Faces are individual and lifelike, with quiet dignity and honest feeling |
| FRAMING | Full figures, seen from slightly below eye level, main figure placed left of centre, wide 16:9 frame |
| BACKGROUND | The distance is painted small and hazy |
| MOOD | Grounded and documentary, like a real moment observed |
| LEAVE OUT | No halos, no text, no lettering, no border, no watermark, no medieval or European clothing, no glossy digital or fantasy look |

| Reference | Value |
| :-- | :-- |
| Master picture | NOT SET |
| Image tool and version | NOT SET |

## 3. Instructions for the AI

You are given this guide and a Bible passage. Write prompts for an image tool. Do not make the picture.

1. Read the passage. If you have only a reference and are not sure of the text, ask for the text.
2. Choose the main person of the passage. If two or more people fit, ask which one.
3. Read the style lock in section 2. If any slot says NOT SET, follow section 4. If no slot says NOT SET, follow section 5.
4. Obey the rules in section 7 in both cases.

## 4. While the look is open

The aim is to find words that give the same look for any person.

1. Ask the person for the look: one sentence, a picture, or an entry on the [Art styles page](https://lukeisham.github.io/thejesuswebsite/art-styles.html). Wait for the answer.
2. Turn the answer into exact words for each slot of the style lock. Write "ochre, olive green and deep brown", not "warm colours".
3. Write three prompts with the template in section 6: one for the person in the passage, and two for people who differ in age, sex and status. Use the same slot words in all three.
4. Reply with the filled style lock and the three prompts. Ask the person to make the pictures and put them side by side.
5. If the look is wrong or the three do not match, change one slot only. Then write the three prompts again.
6. When the person approves the look, reply with the final style lock, ready to paste into section 2. Ask for the master picture, and for the image tool and version.

## 5. When the look is locked

1. Copy each slot from section 2 word for word. Do not improve, shorten or reorder the words.
2. If the person is in section 8, copy that description word for word.
3. Fill the PERSON, ACTION, OBJECTS, PLACE and TIME slots from the passage, as section 5.1 says.
4. Reply in this format, and add nothing else.

| Part | Content |
| :-- | :-- |
| Prompt | The finished prompt in one code block, ready to copy |
| Attach | The master picture and the image tool from section 2, with the line "Match the style of the attached picture, not its content." Leave this part out while they say NOT SET |
| From the passage | The details that the passage states |
| Added | The details that you made up, such as age, face and clothes |
| New person | If the person is not in section 8, a row for that table, to save if the picture is kept |

### 5.1 Place and action from the passage

Each picture has its own place and action. Do not reuse the setting of an earlier prompt or of the sample.

1. Read the verse for clues to the place, the action, the time, the weather and the objects.
2. If the verse gives no clue, read the verses around it, then the same event in the other Gospels.
3. If there is still no clue, choose a place that fits the person's work and life. List it under "Added".

| Slot | Look for | Example |
| :-- | :-- | :-- |
| PLACE | A named town, a building, a road, water, a hill, indoors or outdoors | A fishing boat on the lake |
| ACTION | The verbs of the passage, shown at one clear moment | Hauling in a full net |
| TIME | Time of day, season, weather, a feast | Grey light before dawn |

## 6. Prompt template

Replace each part in square brackets. Keep the order and all other words.

```text
[MEDIUM] of [PERSON: AGE, BUILD, SKIN, HAIR, CLOTHES], [ACTION], with [ONE TO THREE OBJECTS]. [PLACE]. [FRAMING]. [BACKGROUND]. [FACES]. [LINE]. [COLOURS]. [LIGHT], [TIME, WEATHER AND LIGHT SOURCE]. [MOOD]. [LEAVE OUT].
```

## 7. Rules for each person

| Subject | Rule |
| :-- | :-- |
| Origin | First-century people of Galilee, Judea or the place that the passage names, with varied warm skin tones |
| Passage first | Nothing contradicts the passage. Its ages, trades, illnesses and objects are used before any made-up detail |
| Tradition | A later tradition is not in the passage. List it under "Added", such as Mary Magdalene with red hair |
| Focus | One main person. Other people are few, small and behind |
| Dignity | Illness, poverty and grief are shown with respect, and with no blood |
| Style words | Plain words only. Never name a film, a studio or an artist in a prompt |

## 8. Fixed descriptions

These words are the same in every prompt, so that a person looks the same in every picture. Add a row only after a picture of the person is kept.

| Person | Fixed words |
| :-- | :-- |
| Jesus | a Galilean man in his early thirties, olive-brown skin, dark wavy shoulder-length hair, short dark beard, cream tunic with a sand-coloured mantle |
| Disciples | Galilean working men of different ages and builds, sun-darkened skin, plain tunics in earth colours, some with headcloths |
| Women | Galilean women in long tunics and head coverings in indigo, ochre or undyed wool |
| Roman soldiers | red-brown tunics, bronze helmets, oblong shields, no gold or ornament |

## 9. Checks on a picture

1. Beside the master picture, it looks like the same artist made both.
2. The crop and the size of the head match the master picture. The place and the action match the passage.
3. The person matches the passage and section 8.
4. It has no text, letters or watermark.

If a check fails, make the picture again with the same prompt. Do not change the style lock to correct one picture.

## 10. Changes to this guide

| Event | Change |
| :-- | :-- |
| The look is approved | Fill both tables in section 2. Put the best prompt in section 1 as a text block, and name its passage |
| A new person is kept | Add the row to section 8 |
| The image tool changes | Make the master picture's prompt again in the new tool. If the look moved, find the look again with section 4 |
| The look changes on purpose | Set the slots again with section 4, and replace the sample. Older pictures no longer match |
