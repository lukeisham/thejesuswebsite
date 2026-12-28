# Data and Interpretation: Linguistic Clues

The site must know which paragraphs present evidence and which make claims about it, so every
labeller has to draw that line the same way. This is the most important classification task in
the pipeline.

The line is the axis of Signal 3 (row 3, §8 of `ALGORITHM_GUIDE_the_how.md`). The classifier and
the LLM labeller both use it.

**Domain focus:** Wikipedia articles about Jesus and the four Gospels. Primary texts means the
Bible (Gospels, OT quotations and allusions), ancient historians (Josephus, Tacitus, Pliny,
Suetonius, Mara bar Serapion, Lucian, Celsus, Phlegon), ancient authors who wrote before AD 451,
the Council of Chalcedon (Ignatius, Cyprian, Chrysostom, Jerome), named manuscripts (Sinaiticus,
Vaticanus, P52, P66, P75, Bezae, and others), and archaeological reports about
New-Testament-period sites.

## Current labelling rules (two classes)

The labeller assigns two classes: **data** (descriptive) and **interpretation**. There is no
`close` class, because the scorer merges data and close into one descriptive class. Use the
quick test: can a reader check the claim by opening the text or the record? If yes, it is data.
If it is a claim that someone makes about a text, it is interpretation. A paragraph with any
interpretation in it, even beside data, is interpretation. Only a paragraph with data alone is data.

| Data (descriptive) | Example |
|---|---|
| What a primary source says or physical evidence shows: fact, event, place, date, quotation (a bare quotation from scripture or an ancient source too), manuscript reading, finding | "The Pilate inscription was found at Caesarea Maritima in 1961." |
| A retelling of what a gospel narrative says, with its sequence and cross-references | "Jesus adds that unless he departs the Holy Spirit will not arrive." |
| Which gospels or sources contain an event | "The feeding of the five thousand is reported in all four gospels." |
| Two texts side by side, or how they differ, without saying why | "The Synoptics place the event near Bethsaida, while John locates it on the eastern shore." |
| A plain statement about a text that a reader can see by opening it: word count, structure, wording, style, literary technique, where a New Testament word comes from or how it was translated | "The sermon is structured around six antitheses." "Mark sandwiches the cleansing of the temple between the two halves of the fig tree episode." |
| An ancient author (before AD 451, the Council of Chalcedon) reported as a source or quoted, even when explaining a passage | "Cyprian wrote about footwashing." "Jerome describes that James is the same as James, son of Alphaeus." |
| A modern author reporting a record, count, excavation or find, and who did the work | "Socin found from an Ottoman village list that Bethlehem had 539 houses." "The excavations resulted in the discovery of two public buildings." |

| Interpretation | Example |
|---|---|
| Theological meaning, doctrine, what a passage means for faith | "The parable teaches that…" |
| What Christians believe or teach | "The resurrection of Jesus is the Christian belief that…" |
| What scholars or commentators hold, date, assume, agree on or dispute; a modern author's opinion or inference (argued, suggests, observes, notes, believes, may have) | "Most scholars date Mark to around AD 66–74." "Annas and Caiaphas may have sympathized with the Sadducees." |
| A hedged guess about a date, a meaning or a motive (most likely, perhaps, probably, might, could, may have), or a choice of dates ("AD 30 or 33") | "The crucifixion of Jesus occurred in 1st-century Judaea, most likely in AD 30 or AD 33." |
| Any mention of a non-canonical gospel: any gospel other than Matthew, Mark, Luke and John (D-327) | "The parable is also in the Gospel of Thomas." |
| Identifying one person or place with another; theories, hypotheses, criteria | "James the Less is the same as James, the son of Mary of Cleophas." |
| A claim about who wrote a text, when, from which sources, or to which genre it belongs, including a hypothetical source | "The author of Matthew drew on a hypothetical sayings collection known as Q." |
| What later writers (after AD 451), legends, tradition, art or fiction say; a quotation of a later commentator (Bede) who explains a passage, or of a modern scholar cited by author and year; church practice, rites, devotions, sainthood; what people locally believe | "Another legend… is that Joseph is the Wandering Jew." |
| A phrase that names an interpretive school or judges, even when ancient authors are named | "The ancient Christian tradition… unanimously recognized Nicopolis as Emmaus." |
| A claim of significance with no source quoted | "The city is central to the narratives of the gospels." |

A belief, a debate or a hedge beside a find report makes the whole paragraph interpretation. A
report of an excavation, a find or who did the work, with no belief or hedge, is data. A date with
"c.", "circa", "around" or "approximately" right beside it is not a hedge (D-326).

---

## Determination and weighting principle

The classifier looks for the distinction between data (descriptive) and interpretation
(interpretive). Every Wikipedia article is about *something*. The question is whether its content
splits between describing that thing and interpreting or contextualising it. Data is often
concentrated in the lede or opening paragraphs. Where data and interpretation mix without a clean
separation, the article scores worse than one with a clean split. That decision is made on
content, not on whether the paragraphs or headings are tidy. Articles with no discernible
separation are the hardest case for the detector, because the +10/−5/0/0 weighting
(`ALGORITHM_GUIDE_the_how.md` §8) depends on accurate detection.

---

## 1. Data & Primary Evidence (The "What")

**Function:** Objective reporting of what a primary source *says* or what
physical evidence *shows*. The paragraph presents facts that another scholar
could verify by opening the same source — a verse reference, a manuscript
reading, an archaeological measurement, a direct quotation. No analytical
claim is advanced; the paragraph's work is citation and description.

### Linguistic Clues

| Category | Signals |
|---|---|
| **Citation formulas** | "Mark 1:15 records…", "According to Matthew…", "In Luke's account…", "Josephus states…", "Tacitus reports…", "Eusebius writes…", "As Paul argues in Romans…" |
| **Verse-level anchors** | Chapter:verse references used as sentence subjects or direct objects: "John 20:28 calls Jesus 'my Lord and my God'" |
| **Direct quotation** | Block quotes, inline quotes with attribution, quotation marks around verbatim text: "Jesus said to them, '…'" |
| **Manuscript description** | "Codex Sinaiticus reads…", "P52 contains…", "the Western text has…", "folio 14r preserves…", precise codicological/palaeographic detail |
| **Source attribution** | Simple attribution verbs (*states, writes, records, reports, lists, mentions, describes*) with a named primary or ancient source. What a modern scholar *notes* is interpretation |
| **Synoptic parallels (descriptive)** | "Matthew's version includes the Beatitudes (5:3-12); Luke's parallel (6:20-23) lists four blessings followed by four woes" — differences listed without explanation |
| **Archaeological reporting** | "Excavations at Capernaum uncovered a first-century basalt synagogue foundation beneath the fourth-century white limestone synagogue" |
| **Paraphrase without analysis** | Stating what a passage says in the author's own words without adding evaluation: "The parable describes a man who sows seed on four types of soil" |
| **Tense patterns** | Past tense for completed events and historical authors' actions; present tense for what the text "says" or "reads"; neutral/factive verbs |
| **Concrete detail density** | High ratio of specific nouns (personal names, place names, dates, measurements, manuscript shelfmarks) to abstract nouns |
| **Low modifier count** | Minimal adjectival/adverbial modification; facts are stated, not characterised |

### Examples (Jesus / Gospels Domain)

**Direct quotation of a biblical passage:**
> Mark 1:15 records Jesus's first public proclamation: "The time is
> fulfilled, and the kingdom of God is at hand; repent and believe in the
> gospel."

**Citation of an ancient historian (verbatim or close paraphrase):**
> Josephus (*Antiquities* 18.3.3) describes Jesus as "a wise man, if it be
> lawful to call him a man," and reports that he "drew over to him both many
> of the Jews and many of the Gentiles."

**Manuscript variant report (no adjudication):**
> Codex Bezae inserts an additional saying at Luke 6:5 — "On the same day,
> seeing a man working on the Sabbath, he said to him, 'Man, if you know what
> you are doing, you are blessed; but if you do not know, you are cursed and a
> transgressor of the law'" — which is absent from the Alexandrian text-type.

**Synoptic comparison (descriptive only — differences stated, not explained):**
> Matthew traces Jesus's genealogy through David and Abraham in three groups
> of fourteen generations (Matthew 1:1-17). Luke traces through Adam to God
> and lists seventy-seven generations (Luke 3:23-38). Matthew names four women
> in the genealogy (Tamar, Rahab, Ruth, Bathsheba); Luke names none.

**Ancient-author citation (reporting what a church father wrote):**
> Irenaeus (*Against Heresies* 3.1.1) states that "Matthew published his
> Gospel among the Hebrews in their own language, while Peter and Paul were
> preaching the gospel in Rome and founding the church there."

**Archaeological data point:**
> The Pilate inscription, a limestone block discovered at Caesarea Maritima in
> 1961, bears a Latin dedication reading "[…]TIVS PILATVS[…]PRAEFECTVS
> IVDA[EAE]," which gives Pilate's title as *praefectus*.

**Descriptive paraphrase (what the text contains, not what it means):**
> The parable describes a father with two sons. The younger son demands his
> inheritance, leaves home, squanders it, and returns destitute. The father
> runs to meet him, clothes him, and throws a feast. The older son refuses to
> join.

### What data is NOT

- It is NOT evaluating whether a source is reliable or authentic.
- It is NOT explaining *why* an author wrote something. An ancient author's own explanation,
  reported or quoted, is data.
- It is NOT comparing sources to draw a conclusion (though it may list differences factually).
- It is NOT using a quotation as evidence *for* a claim the paragraph is making.

---

## 2. Analysis of the Text Itself (The "How")

A paragraph about how a text works (syntax, rhetoric, structure, vocabulary, sources,
manuscripts) has no class of its own. It is data when a reader can see the statement in the text
or the record. It is interpretation when it makes a claim that reaches beyond that.

| Kind of content | Signals | Class |
|---|---|---|
| **Comparison of texts** | "whereas Matthew has…", "Luke omits Mark's…", "both accounts agree that…", "only John includes…", "the Synoptics lack this detail" | Data. Interpretation if it says why |
| **Source criticism** | "the Q source…", "Markan priority…", "the two-source hypothesis…" | Interpretation: a theory about the sources |
| **Form criticism** | "follows the form of a miracle story…", "the structure of a pronouncement story…", "conforms to the pattern of a healing narrative…" | Interpretation: a claim about genre |
| **Manuscript readings and counts** | "the majority reading…", "attested in P75 and B…" | Data |
| **Text-critical judgement** | "the harder reading is…", "a scribal harmonisation to the Matthean parallel…", "the *lectio difficilior* is…" | Interpretation: an inference |
| **Rhetoric and literary technique** | "the inclusio frames…", "the chiasm centres on…", "Mark sandwiches this episode between…", "the repetition of 'immediately' (*euthys*)…" | Data |
| **Word origin and translation** | where a New Testament word comes from, "*talitha koum* is translated as…" | Data |
| **Structure** | "the pericope divides into three movements…", "an A-B-A' ring structure…", "the discourse is framed by…" | Data |

A literary present tense and a confident register are common in plain statements about a text.
Any hedge makes the paragraph interpretation. An approximate-date word beside a date is not a hedge.

### Examples (Jesus / Gospels Domain)

**Literary structure (data):**
> Mark sandwiches the cleansing of the temple (11:15-19) between the two
> halves of the fig tree episode (11:12-14 and 11:20-25).

If the paragraph adds that the reader is meant to interpret one episode through the other, it is
interpretation.

**Word counts (data):**
> The phrase "kingdom of God" (βασιλεία τοῦ θεοῦ) appears fourteen times in
> Mark but is consistently replaced with "kingdom of heaven" (βασιλεία τῶν
> οὐρανῶν) in Matthew's parallel passages, with only four exceptions (Matthew
> 12:28; 19:24; 21:31; 21:43).

If the paragraph adds that the pattern reflects Matthew's reverential circumlocution for the
divine name, it is interpretation.

**Manuscript evidence (data):**
> The longer ending of Mark (16:9-20) is absent from Codex Sinaiticus (א) and
> Codex Vaticanus (B), the two earliest complete manuscripts of Mark. It
> appears in a shorter, independent form in one Old Latin manuscript (Codex
> Bobbiensis, *k*). Eighteen words in verses 9-20 appear nowhere else in Mark's
> Gospel, and at the transition from verse 8 to verse 9 the subject of the
> sentence shifts from the women to Jesus without a connecting particle.

**Source theory (interpretation, because of the last clause):**
> Of the 661 verses in Mark, approximately 600 appear in Matthew, and roughly
> 350 in Luke. The material shared by Matthew and Luke but absent from Mark —
> approximately 235 verses, predominantly sayings — constitutes the
> hypothetical Q source.

**Form-critical analysis of genre (interpretation):**
> The healing of the paralytic lowered through the roof (Mark 2:1-12) embeds a
> controversy dialogue (verses 6-10) within a miracle story frame (verses
> 1-5, 11-12). The pronouncement "the Son of Man has authority on earth to
> forgive sins" (verse 10) functions as the climactic saying typical of the
> pronouncement-story form identified by Bultmann.

---

## 3. Interpretation & Contextualization (The "Why" & "So What?")

**Function:** Applying specific methodologies (historical criticism, social-
scientific models, redaction criticism, literary theory, theological hermeneutics)
to infer authorial intent, historical reality behind the text, theological
meaning, community context, or theoretical conclusions. The paragraph *uses*
primary texts as evidence for a claim that cannot be verified simply by opening
the source. It answers "what does this mean?" and "why does it matter?"

### Linguistic Clues

| Category | Signals |
|---|---|
| **Historical Jesus reconstruction** | "the historical Jesus likely…", "the criterion of embarrassment suggests…", "authentic Jesus tradition…", "the criterion of multiple attestation supports…", "it is improbable the early church would have invented…", "Jesus probably spoke of…" |
| **Redaction-critical conclusions** | "Matthew's addition of… reflects his community's concern with…", "Luke alters Mark's portrait of the disciples in order to…", "by relocating this saying to the Sermon on the Mount, Matthew presents Jesus as…" |
| **Theological interpretation** | "this passage teaches…", "the theological significance of…", "Christologically, the passage asserts…", "the eschatological dimension of…", "the soteriological implication is…" |
| **Methodological framing** | "applying a postcolonial reading of…", "through a feminist hermeneutical lens…", "using social-scientific models of honour and shame…", "employing reader-response criticism…", "drawing on memory theory…" |
| **Epistemic hedging** | *probably, may reflect, could suggest, it is plausible that, appears to indicate, seems to imply, might be, is best understood as, likely represents* — high density of these signals is the single strongest sign of interpretation |
| **Modal verbs** | *would have, could have, might have, must have* — reconstructing counterfactuals or inferring unobservable states |
| **Abstract / theoretical vocabulary** | *agency, social stratification, honour-shame dynamics, covenant theology, realised eschatology, high Christology, proto-orthodox, community formation, identity construction, power relations* |
| **Scholarly attribution + stance** | "Ehrman argues…", "Wright contends…", "Meier concludes…", "Sanders demonstrates…", "Dunn has shown…" — naming a scholar AND characterising their contribution as persuasive |
| **Macro-connectives** | *thus, therefore, consequently, it follows that, this implies that, the implication is, this suggests that* — drawing a conclusion from preceding data or analysis |
| **Historical-context claims** | "this reflects Second Temple Jewish expectations of…", "Hellenistic influence on the community explains…", "the post-70 CE context accounts for…", "within first-century Galilean agrarian society…" |
| **Authenticity judgments** | "the saying is likely authentic because…", "this passage appears to be a later community creation…", "the *ipsissima vox* of Jesus is preserved here…", "the evangelist has shaped this tradition to address…" |
| **Debate positioning** | "the consensus view holds…", "a minority of scholars contend…", "the traditional attribution has been challenged by…", "recent scholarship has overturned…", "the debate turns on whether…" |

### Examples (Jesus / Gospels Domain)

**Redaction-critical conclusion:**
> Matthew's addition of the flight to Egypt (2:13-15) and his quotation of
> Hosea 11:1 ("Out of Egypt I have called my son") constructs a Moses-typology
> that presents Jesus as the new and greater Moses. This reflects Matthew's
> broader program of portraying Jesus as the fulfilment and surpassing of
> Israel's foundational figures, likely addressed to a community in debate
> with formative Judaism about the true heir of Israel's scriptures.

**Historical Jesus reconstruction using criteria of authenticity:**
> Applying the criterion of multiple attestation, Jesus's use of *Abba* as an
> address to God appears in Mark (14:36), the Q tradition (Matthew 6:9 //
> Luke 11:2), and independent Pauline material (Romans 8:15; Galatians 4:6).
> The term's appearance across three independent strands of tradition, combined
> with the criterion of dissimilarity — *Abba* as an intimate familial address
> is atypical of both first-century Jewish prayer convention and early
> Christian liturgical practice — suggests this mode of address originates
> with the historical Jesus rather than the post-Easter community.

**Theological interpretation:**
> The christological title "Son of Man" (ὁ υἱὸς τοῦ ἀνθρώπου) functions on
> three levels in Mark's Gospel: it appears in sayings about Jesus's earthly
> authority (2:10, 2:28), his suffering and death (8:31; 9:31; 10:33-34), and
> his future eschatological glory (8:38; 13:26; 14:62). Mark thus holds
> together a paradox — the Son of Man who suffers is also the Son of Man who
> will come in glory — suggesting that for Mark, Jesus's authority is
> expressed precisely through his suffering rather than despite it.

**Social-scientific interpretation:**
> When the prodigal son demands his inheritance while his father is still
> living (Luke 15:12), he is, within the honour-shame framework of
> first-century Mediterranean society, effectively wishing his father dead.
> The father's response — running to meet the son (15:20) — is equally
> shocking: an elderly Middle Eastern patriarch would not run; running
> requires lifting one's robes and exposing the legs, a shameful act. Luke
> constructs this double breach of social convention to emphasise the
> radical, honour-relinquishing nature of divine forgiveness.

**Scholarly debate reporting (interpretive, not neutral):**
> E.P. Sanders' concept of "covenantal nomism" — that first-century Judaism
> understood Torah observance not as a means of *entering* the covenant but of
> *staying within* a covenant already established by God's grace — has
> reshaped the debate about Jesus's conflicts with the Pharisees. The "New
> Perspective on Paul" (Dunn, Wright) extends this insight by arguing that
> Paul's polemic against "works of the law" targets Jewish ethnic boundary
> markers (circumcision, food laws, calendar observance) rather than a
> supposed legalistic works-righteousness. This has required a corresponding
> re-reading of Jesus's Sabbath and purity controversies as intra-Jewish
> disputes about covenant identity rather than a rejection of Torah itself.

**Connecting text to historical context:**
> Jesus's cleansing of the temple (Mark 11:15-17) is best understood against
> the backdrop of the temple's economic role in first-century Jerusalem.
> Following Herod the Great's massive expansion of the temple complex
> (begun ~20 BCE), the institution functioned not only as a religious centre
> but as Jerusalem's primary economic engine — the site of pilgrimage,
> currency exchange (Tyrian shekels for the temple tax), animal commerce, and
> a treasury that held private deposits. Jesus's action and his quotation of
> Isaiah 56:7 and Jeremiah 7:11 would have been perceived as a symbolic
> prophetic critique of the entire temple economy, not merely an objection to
> commercial activity in a sacred space.

### What interpretation includes and excludes

- It includes a plain report that a scholar holds a view, with no evaluation of it.
- It is NOT listing differences between sources — it is explaining *why* those
  differences matter.

---

## Boundary Cases: Common Grey Zones

Real paragraphs frequently mix both classes. Any interpretation makes the whole paragraph
interpretation. The following cases help where signals are ambiguous.

### 1. "According to [source], [claim]"

| Construction | Class | Why |
|---|---|---|
| "According to Mark 1:15, Jesus proclaimed the kingdom." | **data** | Reports what the text says; no analysis |
| "According to Schweitzer, Jesus proclaimed an imminent apocalyptic kingdom." | **interpretation** | Cites a scholar to advance a specific interpretive claim |
| "According to Matthew 5:17, Jesus came not to abolish the law but to fulfil it — a statement that Matthew's community likely deployed against Pauline-influenced critics." | **interpretation** | The first clause is data; the second is a redactional inference. Any interpretation makes the paragraph interpretation |

**Heuristic:** if the paragraph uses the source as a launchpad for a claim the source
itself doesn't make, it's interpretation.

### 2. Synoptic comparison: data or interpretation?

| Paragraph shape | Class | Why |
|---|---|---|
| "Matthew has 'kingdom of heaven'; Mark has 'kingdom of God.'" | **data** | Pure difference listing |
| "Matthew has 'kingdom of heaven'; Mark has 'kingdom of God.' Matthew substitutes 'heaven' for 'God' as a Jewish reverential circumlocution." | **interpretation** | The second sentence explains the difference |
| "Matthew has 'kingdom of heaven' (32×) while Mark uses 'kingdom of God' (14×). Matthew retains 'kingdom of God' in only four passages (12:28; 19:24; 21:31; 21:43)." | **data** | Counts and a list of passages: a direct observation about the texts |
| "Matthew has 'kingdom of heaven' (32×) while Mark uses 'kingdom of God' (14×). The consistent substitution pattern is a well-established feature of Matthew's redaction." | **interpretation** | Claims an established scholarly view about how the text was made (redaction) |

**Heuristic:** setting texts side by side, counting words and listing where a phrase occurs are
data. Claiming how a text was made (authorship, dating, sources, redaction, genre) is
interpretation. Plain statements about structure, wording or style are data. If the paragraph stays at the level of *what* the texts say and *how*
they relate structurally, it's data. The moment it explains *why* the
difference exists in terms of authorial intent, community context, or theological
program, it's interpretation.

### 3. Paraphrasing a gospel narrative or parable

| Paragraph shape | Class | Why |
|---|---|---|
| "The parable of the Good Samaritan (Luke 10:30-35) describes a man beaten by robbers. A priest and a Levite pass by; a Samaritan stops, bandages his wounds, and pays for his care." | **data** | Pure descriptive paraphrase |
| "The parable's structure places the priest and Levite in parallel — both 'see' and 'pass by on the other side' (10:31-32) — before the Samaritan's series of seven compassionate actions (10:33-35) breaks the pattern emphatically." | **data** | A plain statement about structure; no claim about meaning |
| "Luke places this parable immediately after a lawyer's question about inheriting eternal life (10:25), forcing the reader to reinterpret 'neighbour' not as a fellow Israelite but as the ethnic outsider — a Lukan theme that culminates in the mission to the Gentiles in Acts." | **interpretation** | Uses the structure to make a claim about Luke's theological program |

### 4. Reporting scholarly views

| Paragraph shape | Class | Why |
|---|---|---|
| "Scholars are divided on the dating of Mark's Gospel, with proposals ranging from the mid-50s to the early 70s CE." | **interpretation** | Cites secondary sources who debate a date; the reader cannot check it by opening a primary source |
| "The majority of scholars date Mark to shortly before or after 70 CE, citing the Olivet Discourse's apparent allusion to the temple's destruction (Mark 13:2, 14)." | **interpretation** | Reports a scholarly consensus and the evidence it cites; still a claim made by secondary sources |
| "Mark's Gospel is best dated to shortly after 70 CE. The specificity of Mark 13:14's 'abomination of desolation' and the Gospel's concern with suffering and persecution fit a post-war context in which the temple's destruction required theological explanation." | **interpretation** | Takes a position and argues for it using evidence |

**Heuristic:** any sentence that says what scholars hold, date, agree on, or dispute is
interpretation, whether it reports a debate, a consensus, or one scholar's note on a source
("which some scholars note conflicts with Mishnaic law"). Words such as "scholars",
"most scholars", "virtually all scholars" and "which some scholars note" are the clue.

### 5. Presenting archaeological evidence

| Paragraph shape | Class | Why |
|---|---|---|
| "Excavations at Capernaum uncovered a first-century basalt synagogue foundation." | **data** | Reports a finding |
| "The Capernaum synagogue's first-century basalt foundation underlies the fourth-century limestone structure, indicating continuous sacred use of the site across at least three centuries." | **interpretation** | Infers continuous use from the find |
| "The existence of a first-century synagogue at Capernaum corroborates the Gospel accounts of Jesus teaching in Galilean synagogues (Mark 1:21; Luke 4:31), suggesting the evangelists' portrayal of Jesus's Galilean ministry has a plausible archaeological foundation." | **interpretation** | Uses the data to support a claim about historical reliability of the Gospels |

### 6. Naming where something appears, and what believers hold

| Paragraph shape | Class | Why |
|---|---|---|
| "The feeding of the five thousand is a miracle of Jesus reported in all four gospels." | **data** | Names which sources contain the event; no comparison of what they say |
| "It appears in all three Synoptic Gospels: Mark 13, Matthew 24-25, and Luke 21." | **data** | Same: a list of where the passage is |
| "All four gospels report that women were the first to discover the empty tomb." | **data** | Same |
| "The resurrection of Jesus is the Christian belief that God raised Jesus from the dead on the third day." | **interpretation** | States what believers hold, which cannot be checked in a source |
| "The Ascension of Jesus is the Christian teaching that Christ physically departed from Earth." | **interpretation** | Same |
| "The city is central to the narratives of the gospels, particularly the events of Jesus's final week." | **interpretation** | A claim of significance with no source quoted |
| "The Golden Legend records the grand lifestyle imagined for Martha and her siblings." | **interpretation** | What a later legend says about a figure |

**Heuristic:** naming the sources that contain something, or comparing and counting what they say,
is data. Claiming how a text was made is interpretation. Stating what believers, scholars, later writers or
legends hold or say, or that something is significant, with no source quoted, is interpretation.

---

### 7. Modern work on a site, and hedges

| Paragraph shape | Class | Why |
|---|---|---|
| "In 1905, Kohl and Watzinger began a study of Galilean synagogues. The excavations resulted in the discovery of two public buildings." | **data** | Who did the work and what was found; no belief or hedge |
| "The excavation revealed evidence of a substantial Roman village. Alexandre believes the site is precisely identified by Josephus, but other scholars disagree." | **interpretation** | A belief and a debate sit beside the find |
| "The crucifixion of Jesus occurred in 1st-century Judaea, most likely in AD 30 or AD 33." | **interpretation** | A hedged date |
| "Chrysostom: \"Wherein observe the thoughtfulness and affection of the servants…\"" | **data** | A Church Father (before AD 451) quoted, even when he explains a passage |
| "Bede: Figuratively; Peter's house is the Law…" | **interpretation** | A later commentator (after AD 451) explains a passage |
| "Mark sandwiches the cleansing of the temple between the two halves of the fig tree episode." | **data** | Structure, visible in the text |

---

## Summary: The Quick Test

For any paragraph, ask two questions in order:

1. **Can a reader check every claim in the paragraph by opening the cited text or record?**
   - Yes → Data
   - No → continue to question 2

2. **Does the paragraph hold a belief, a debate, a hedge, an inference, a claim about who wrote a text, when, from which sources or to which genre, a claim of significance, or what later writers, tradition or believers say?**
   - Yes → Interpretation
   - No → Data

One interpretation anywhere in the paragraph makes the whole paragraph interpretation.
