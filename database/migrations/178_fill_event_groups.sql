-- Migration 178: Give each events record its subcategory.
--
-- Need: evidence.event_group is empty on every events record, so the Events
-- subcategories hold nothing.
--
-- Fix: set the group of each record from its arbor lane (migration 155), which
-- uses the same nine groups. A record is found by its slug. A group that is
-- already set is left alone. "the-pre-incarnation" comes before the first
-- group, so it stays empty.
--
-- Run: applied by deploy.sh with the other migrations (api/lib/migrations.js
-- wraps the file in one transaction).

UPDATE evidence SET event_group = 'birth-and-childhood'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-birth-of-john-the-baptist-announced-to-zacharias',
    'the-birth-of-jesus-announced-to-mary',
    'elizabeth-greets-mary',
    'the-magnificat-of-mary',
    'the-birth-and-childhood-of-john-the-baptist',
    'the-birth-of-jesus-announced-to-joseph',
    'the-birth-of-jesus',
    'the-angels-and-the-shepherds',
    'the-circumcision-of-jesus',
    'the-presentation-in-the-temple',
    'the-visit-of-the-magi',
    'the-flight-to-egypt-and-the-slaughter-at-bethlehem',
    'the-return-from-egypt-to-nazareth',
    'the-childhood-of-jesus-at-nazareth',
    'the-boy-jesus-visits-jerusalem',
    'the-eighteen-years-at-nazareth'
);

UPDATE evidence SET event_group = 'beginnings-of-ministry'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-time-of-the-beginning',
    'john-the-baptist-and-his-message',
    'a-sample-of-johns-preaching',
    'john-foretells-the-messiah',
    'the-baptism-of-jesus',
    'the-temptation-of-jesus',
    'johns-testimony-to-the-delegation-from-jerusalem',
    'john-identifies-jesus-as-the-messiah',
    'the-first-disciples',
    'the-first-miracle-at-cana',
    'the-first-stay-at-capernaum',
    'the-first-cleansing-of-the-temple',
    'the-interview-with-nicodemus',
    'the-parallel-ministry-of-jesus-and-john',
    'jesus-leaves-judea',
    'the-samaritan-woman-at-jacobs-well',
    'the-arrival-in-galilee'
);

UPDATE evidence SET event_group = 'great-galilean-ministry'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'teaching-in-galilee',
    'the-noblemans-son-healed',
    'the-first-rejection-at-nazareth',
    'the-new-home-in-capernaum',
    'the-call-of-the-four-fishermen',
    'the-demoniac-in-the-synagogue-at-capernaum',
    'peters-mother-in-law-and-many-others-healed',
    'the-first-tour-of-galilee',
    'the-healing-of-a-leper',
    'the-paralytic-lowered-through-the-roof',
    'the-call-of-matthew-and-his-feast',
    'the-question-about-fasting',
    'the-lame-man-healed-at-a-feast-in-jerusalem',
    'plucking-grain-on-the-sabbath',
    'the-withered-hand-healed-on-the-sabbath',
    'healing-crowds-by-the-sea-of-galilee',
    'the-choosing-of-the-twelve',
    'the-sermon-on-the-mount',
    'the-centurions-servant-healed',
    'the-widows-son-raised-at-nain',
    'the-message-from-john-the-baptist',
    'woes-on-the-unrepentant-cities',
    'the-anointing-in-the-house-of-simon-the-pharisee',
    'the-second-tour-of-galilee',
    'the-charge-of-league-with-beelzebul',
    'the-demand-for-a-sign',
    'the-mother-and-brothers-of-jesus',
    'the-first-great-group-of-parables',
    'the-stilling-of-the-storm',
    'the-gerasene-demoniac',
    'jairuss-daughter-and-the-woman-who-touched-his-garment',
    'two-blind-men-and-a-mute-demoniac',
    'the-last-visit-to-nazareth',
    'the-third-tour-of-galilee-and-the-sending-of-the-twelve',
    'herods-fears-and-the-death-of-john-the-baptist'
);

UPDATE evidence SET event_group = 'training-of-the-twelve'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-feeding-of-the-five-thousand',
    'jesus-refuses-to-be-made-king',
    'jesus-walks-on-the-water',
    'the-reception-at-gennesaret',
    'the-crisis-at-capernaum-and-the-bread-of-life',
    'the-dispute-over-handwashing',
    'the-syrophoenician-womans-daughter',
    'the-deaf-man-healed-and-the-four-thousand-fed',
    'the-attack-at-magadan',
    'the-blind-man-of-bethsaida',
    'peters-confession-near-caesarea-philippi',
    'jesus-first-foretells-his-death-and-resurrection',
    'the-coming-of-the-son-of-man-foretold',
    'the-transfiguration',
    'the-question-about-elijah',
    'the-demon-possessed-boy',
    'death-and-resurrection-foretold-again-in-galilee',
    'the-temple-tax',
    'the-dispute-over-who-is-greatest',
    'johns-mistaken-zeal-rebuked',
    'forgiveness-and-the-unmerciful-servant',
    'the-cost-of-following-jesus',
    'the-unbelief-of-the-brothers-of-jesus',
    'the-private-journey-to-jerusalem-through-samaria'
);

UPDATE evidence SET event_group = 'later-judean-and-perean'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'jesus-at-the-feast-of-tabernacles',
    'the-woman-caught-in-adultery',
    'the-light-of-the-world',
    'the-attempt-to-stone-jesus-in-the-temple',
    'the-man-born-blind',
    'the-good-shepherd',
    'the-mission-of-the-seventy',
    'the-lawyer-and-the-good-samaritan',
    'jesus-with-martha-and-mary',
    'teaching-on-prayer',
    'the-beelzebul-charge-repeated',
    'woes-at-a-pharisees-table',
    'teaching-on-hypocrisy-greed-and-watchfulness',
    'the-call-to-repent-and-the-barren-fig-tree',
    'the-crippled-woman-healed-on-the-sabbath',
    'the-feast-of-dedication',
    'the-withdrawal-beyond-the-jordan',
    'teaching-in-perea-and-the-warning-about-herod',
    'dinner-with-a-leading-pharisee',
    'counting-the-cost-of-discipleship',
    'the-lost-sheep-lost-coin-and-lost-son',
    'three-parables-on-stewardship',
    'the-raising-of-lazarus',
    'the-aftermath-of-the-raising-of-lazarus',
    'the-last-journey-to-jerusalem',
    'two-parables-on-prayer',
    'teaching-on-divorce',
    'jesus-and-the-little-children',
    'the-rich-young-ruler',
    'the-ambition-of-james-and-john',
    'blind-bartimaeus-healed',
    'zacchaeus-and-the-parable-of-the-pounds'
);

UPDATE evidence SET event_group = 'last-ministry-in-jerusalem'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-arrival-at-bethany',
    'the-triumphal-entry',
    'the-fig-tree-cursed-and-the-temple-cleansed-again',
    'the-greeks-seek-jesus',
    'the-fig-tree-found-withered',
    'the-authority-of-jesus-challenged',
    'paying-tribute-to-caesar',
    'the-sadducees-question-about-the-resurrection',
    'the-great-commandment',
    'the-question-about-davids-son',
    'woes-on-the-scribes-and-pharisees',
    'the-widows-offering'
);

UPDATE evidence SET event_group = 'in-the-shadow'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-olivet-discourse',
    'jesus-foretells-his-crucifixion',
    'the-anointing-at-bethany',
    'judas-agrees-to-betray-jesus',
    'preparation-for-the-passover',
    'the-last-passover-meal',
    'jesus-washes-the-disciples-feet',
    'the-betrayer-identified',
    'peters-denial-foretold',
    'the-institution-of-the-lords-supper',
    'the-farewell-discourse-in-the-upper-room',
    'the-discourse-on-the-way-to-gethsemane',
    'the-high-priestly-prayer',
    'the-agony-in-gethsemane'
);

UPDATE evidence SET event_group = 'arrest-trial-and-crucifixion'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-betrayal-and-arrest',
    'the-examination-before-annas',
    'the-trial-before-caiaphas',
    'peter-denies-jesus-three-times',
    'the-sanhedrin-condemns-jesus-at-dawn',
    'the-remorse-and-death-of-judas',
    'the-first-appearance-before-pilate',
    'jesus-before-herod-antipas',
    'the-second-appearance-before-pilate',
    'the-soldiers-mock-jesus',
    'the-way-to-the-cross',
    'the-first-three-hours-on-the-cross',
    'the-darkness-and-death-of-jesus',
    'the-signs-at-the-death-of-jesus',
    'the-burial-of-jesus',
    'the-watch-at-the-tomb'
);

UPDATE evidence SET event_group = 'resurrection-and-ascension'
WHERE gospel_category = 'events' AND event_group IS NULL AND slug IN (
    'the-women-set-out-for-the-tomb',
    'the-earthquake-and-the-stone-rolled-away',
    'the-empty-tomb-announced-by-angels',
    'peter-and-john-visit-the-tomb',
    'jesus-appears-to-mary-magdalene',
    'jesus-appears-to-the-other-women',
    'the-guards-report-to-the-jewish-rulers',
    'the-road-to-emmaus',
    'the-report-of-the-two-disciples',
    'jesus-appears-to-the-disciples-without-thomas',
    'jesus-appears-to-thomas',
    'jesus-appears-by-the-sea-of-galilee',
    'the-appearance-to-five-hundred-and-the-great-commission',
    'jesus-appears-to-five-hundred',
    'the-great-commission',
    'jesus-appears-to-james',
    'the-final-commission',
    'the-ascension-event',
    'pentecost',
    'the-return-of-jesus'
);
