# People pictures

This guide lets an AI write prompts for pictures of the people in the Gospels, and it keeps one look across all of them, whichever AI or session writes the next prompt.

## 1. Sample prompt

No picture of this type exists yet. The look is still open.

## 2. Style lock

These words are the look. While any row says NOT SET, the look is open. When no row says NOT SET, the look is locked, and every prompt repeats these words exactly.

| Slot | Fixed words |
| :-- | :-- |
| MEDIUM | NOT SET |
| LINE | NOT SET |
| COLOURS | NOT SET |
| LIGHT | NOT SET |
| FACES | NOT SET |
| FRAMING | NOT SET |
| BACKGROUND | NOT SET |
| MOOD | NOT SET |
| LEAVE OUT | NOT SET |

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
3. Fill the PERSON, ACTION and OBJECTS slots from the passage.
4. Reply in this format, and add nothing else.

| Part | Content |
| :-- | :-- |
| Prompt | The finished prompt in one code block, ready to copy |
| Attach | The master picture and the image tool from section 2, with the line "Match the style of the attached picture, not its content." |
| From the passage | The details that the passage states |
| Added | The details that you made up, such as age, face and clothes |
| New person | If the person is not in section 8, a row for that table, to save if the picture is kept |

## 6. Prompt template

Replace each part in square brackets. Keep the order and all other words.

```text
[MEDIUM] of [PERSON: AGE, BUILD, SKIN, HAIR, CLOTHES], [ACTION], with [ONE TO THREE OBJECTS FROM THE PASSAGE]. [FRAMING]. [BACKGROUND]. [FACES]. [LINE]. [COLOURS]. [LIGHT]. [MOOD]. [LEAVE OUT].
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
2. The crop, the size of the head and the background match the master picture.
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
