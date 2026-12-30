# The Jesus Website

This page introduces an archive of historical information about Jesus, and explains how people can help build it as editors.

[thejesuswebsite.org](https://thejesuswebsite.org)

[Module map](https://lukeisham.github.io/thejesuswebsite/): the code's modules and files, by layer.

---

## 1. For AI assistants (MCP)

This project includes an MCP (Model Context Protocol) server that exposes records, essays, lists, news and blog posts for AI assistants — to search and copy.

**Hosted endpoint:** `https://thejesuswebsite.org/mcp`

See [mcp-server/README.md](mcp-server/README.md) for setup and usage.

---

## 2. Contribute as an editor

Editors add and change the archive's records, essays, lists, news and blog posts. The site owner invites each editor. No public accounts exist.

### 2.1 How an editor joins

| Step | Who | What happens |
| :-- | :-- | :-- |
| 1 | Editor | Contacts the owner (section 3) and gives a name, called a handle |
| 2 | Owner | Creates a one-time invite link for that handle in the admin settings |
| 3 | Owner | Sends the link to the editor. It works for 48 hours and can be used once |
| 4 | Editor | Opens the link on the device they will use and creates a passkey (a sign-in key stored on that device) |
| 5 | Editor | Signs in to the admin with that passkey |

### 2.2 Notes for editors

| Topic | Detail |
| :-- | :-- |
| Devices | Each invite registers one device. To add a second device, ask the owner to remove you and invite you again |
| Sign-in | Passkeys only. There is no password |
| Rights | Every editor has the same rights. There is no separate publisher role |
| Removal | The owner can remove an editor at any time. This ends their passkeys and sessions |

---

## 3. Contact

Email **luke@balaclavapc.org** to ask about becoming an editor, or about the archive.

---

## 4. License

[CC BY-NC 4.0](LICENSE). You can share and adapt this work for non-commercial use, with credit. The license does not cover ESV Bible text, or pictures, map data and quotations credited to other sources.

---

## 5. Site Images

For some data, such as archeological sites or artefacts I've used open-source photographs. For other records I've used a mixture of AI-generated images and open-source religious art.

| Page | What it covers |
| :-- | :-- |
| [Religious art styles](https://lukeisham.github.io/thejesuswebsite/art-styles.html) | The artists and pictures that guide my search for open sourced licensed art |
| [Illustrated Bibles](https://lukeisham.github.io/thejesuswebsite/illustrated-bibles.html) | A short history of pictures in printed Bibles, and how each kind was made |
| [Illustration-style planning](https://lukeisham.github.io/thejesuswebsite/illustration-styles.html) | The planned picture style for each kind of record, with samples and a prompt checker |

---

## 6. Parallel projects

Other projects that gather biblical or early Christian data.

| Project | Summary | Website | GitHub |
| :-- | :-- | :-- | :-- |
| All Historical Evidence of Jesus Christ | Chronological research dossier with copies of the cited sources | [site](https://sybil-solutions.github.io/all-historical-evidence-of-jesus-christ/) | [all-historical-evidence-of-jesus-christ](https://github.com/sybil-solutions/all-historical-evidence-of-jesus-christ) |
| Bible Ontology | AI-built knowledge graph of the Bible, each link tied to a verse, with an MCP server | [bibleontology.org](https://bibleontology.org/) | [bibleontology](https://github.com/bibleontology/bibleontology) |
| The Ministry of Jesus | Darren Rowse's visual harmony of the four Gospels | [harmony.darrenrowse.com](https://harmony.darrenrowse.com/) | — |
| STEPBible | Bible study tool from Tyndale House, with open original-language data | [stepbible.org](https://www.stepbible.org) | [STEPBible-Data](https://github.com/STEPBible/STEPBible-Data) |
| Theographic | Linked data on biblical people, places, periods and passages | [viz.bible](https://viz.bible) | [theographic-bible-metadata](https://github.com/robertrouse/theographic-bible-metadata) |
| OpenBible.info Geocoding | Locations for places named in the Bible | [openbible.info/geo](https://www.openbible.info/geo/) | [Bible-Geocoding-Data](https://github.com/openbibleinfo/Bible-Geocoding-Data) |
| Sefaria | Open library of Jewish texts and the links between them | [sefaria.org](https://www.sefaria.org) | [Sefaria-Project](https://github.com/Sefaria/Sefaria-Project) |
| Patristic Text Archive | Open digital editions of early Christian texts | [pta.bbaw.de](https://pta.bbaw.de) | [pta_data](https://github.com/PatristicTextArchive/pta_data) |
| Pleiades | Gazetteer of ancient places | [pleiades.stoa.org](https://pleiades.stoa.org) | [pleiades.datasets](https://github.com/isawnyu/pleiades.datasets) |
| CSNTM | Photographs of Greek New Testament manuscripts | [csntm.org](https://www.csntm.org) | — |
| Leon Levy Dead Sea Scrolls Digital Library | Photographs of the Dead Sea Scrolls | [deadseascrolls.org.il](https://www.deadseascrolls.org.il) | — |

---

## 7. Work to do

- Finish manuscript sentences in evidence records
- Finish Census of Quirinius essay
- Continue seeding records with Biblical illustrations
- Fix Timeline
- Improve maps
- Semi-animated Journey timeline diagram
- Full manuscript, place and object photographs
- Finish Wikipedia algorithm
