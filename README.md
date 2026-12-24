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
| Rights | Every editor has the same rights. There is no separate publisher role yet |
| Removal | The owner can remove an editor at any time. This ends their passkeys and sessions |

---

## 3. Contact

Email **luke@balacalvapc.org** to ask about becoming an editor, or about the archive.

---

## 4. License

[CC BY-NC 4.0](LICENSE). You can share and adapt this work for non-commercial use, with credit.

---

## 5. Image prompting

The [picture prompts page](https://lukeisham.github.io/thejesuswebsite/prompt-guides.html) is a record of the past prompts behind the site's AI pictures, and a tool for new ones. Enter a passage there to make a new prompt of the same type. The [art styles page](https://lukeisham.github.io/thejesuswebsite/art-styles.html) shows the artists and pictures that guide the search for more openly licensed art. Its source is in [docs/image-prompts/](docs/image-prompts/).

The [illustrated Bibles page](https://lukeisham.github.io/thejesuswebsite/illustrated-bibles.html) is a short history of pictures in printed Bibles, and how each kind was made.

The [illustration-style planning page](https://lukeisham.github.io/thejesuswebsite/illustration-styles.html) sets the planned picture style for each kind of record, with samples.

Pictures do not have to be made with an image tool. Public-domain or openly licensed artwork and photographs, such as those on [Wikimedia Commons](https://commons.wikimedia.org/) or in museum open-access collections, can be used too. Check the licence of each one, and give its source in the caption.
