-- Migration 122: Italicise the artwork titles in the stored picture captions.
--
-- Need: the public pages draw a title in italics only between asterisks, and
-- these captions were stored without them.
--
-- Fix: add the asterisks where the caption is still exactly the stored text, so
-- an edited caption is left alone and a second run changes nothing. Captions of
-- photos and of the parable illustrations name no artwork and stay upright.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

BEGIN;

CREATE TEMP TABLE IF NOT EXISTS caption_titles (old TEXT PRIMARY KEY, new TEXT NOT NULL);

INSERT OR IGNORE INTO caption_titles (old, new) VALUES
    ('"I Thirst": The Vinegar Given to Jesus, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*"I Thirst": The Vinegar Given to Jesus*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('Abraham''s Journey from Ur to Canaan, József Molnár, 1850. Hungarian National Gallery, Budapest. Public domain. Source: Wikimedia Commons.',
     '*Abraham''s Journey from Ur to Canaan*, József Molnár, 1850. Hungarian National Gallery, Budapest. Public domain. Source: Wikimedia Commons.'),
    ('Agnus Dei, Francisco de Zurbarán, c. 1635 to 1640. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.',
     '*Agnus Dei*, Francisco de Zurbarán, c. 1635 to 1640. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.'),
    ('Christ Blessing the Children, Nicolaes Maes, c. 1652–53. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Christ Blessing the Children*, Nicolaes Maes, c. 1652–53. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Christ Crucified, Diego Velázquez, c. 1632. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.',
     '*Christ Crucified*, Diego Velázquez, c. 1632. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.'),
    ('Christ Driving the Money Changers from the Temple, Rembrandt, 1626. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Christ Driving the Money Changers from the Temple*, Rembrandt, 1626. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Christ Enthroned with Saints, Bernardo Daddi, c. 1325. The Metropolitan Museum of Art, New York. Public domain. Source: Wikimedia Commons.',
     '*Christ Enthroned with Saints*, Bernardo Daddi, c. 1325. The Metropolitan Museum of Art, New York. Public domain. Source: Wikimedia Commons.'),
    ('Christ Healing the Blind, El Greco, c. 1570. The Metropolitan Museum of Art, New York. Public domain. Source: Wikimedia Commons.',
     '*Christ Healing the Blind*, El Greco, c. 1570. The Metropolitan Museum of Art, New York. Public domain. Source: Wikimedia Commons.'),
    ('Christ Healing the Sick (The Hundred Guilder Print), Rembrandt, c. 1648. Etching. Public domain. Source: Wikimedia Commons.',
     '*Christ Healing the Sick (The Hundred Guilder Print)*, Rembrandt, c. 1648. Etching. Public domain. Source: Wikimedia Commons.'),
    ('Christ and St Mary Magdalen at the Tomb, Rembrandt, 1638. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Christ and St Mary Magdalen at the Tomb*, Rembrandt, 1638. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Christ before Pilate (Ecce Homo), Rembrandt, 1634. Oil sketch. Public domain. Source: Wikimedia Commons.',
     '*Christ before Pilate (Ecce Homo)*, Rembrandt, 1634. Oil sketch. Public domain. Source: Wikimedia Commons.'),
    ('Christ before the High Priest, Gerard van Honthorst, c. 1617. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Christ before the High Priest*, Gerard van Honthorst, c. 1617. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Christ in Gethsemane, Heinrich Hofmann, 1886. Riverside Church, New York. Public domain. Source: Wikimedia Commons.',
     '*Christ in Gethsemane*, Heinrich Hofmann, 1886. Riverside Church, New York. Public domain. Source: Wikimedia Commons.'),
    ('Christ in Limbo, Fra Angelico, c. 1450. Convent of San Marco, Florence. Public domain. Source: Wikimedia Commons.',
     '*Christ in Limbo*, Fra Angelico, c. 1450. Convent of San Marco, Florence. Public domain. Source: Wikimedia Commons.'),
    ('Christ''s Entry into Jerusalem, Benjamin Robert Haydon, 1814–20. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Christ''s Entry into Jerusalem*, Benjamin Robert Haydon, 1814–20. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Daniel''s vision of the four beasts and the Ancient of Days, Silos Apocalypse, scribes Petrus and Dominicus, 1109. British Library, Add MS 11695, f.240. CC0. Source: Wikimedia Commons.',
     '*Daniel''s vision of the four beasts and the Ancient of Days*, Silos Apocalypse, scribes Petrus and Dominicus, 1109. British Library, Add MS 11695, f.240. CC0. Source: Wikimedia Commons.'),
    ('David Anointed by Samuel, Jan Victors. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*David Anointed by Samuel*, Jan Victors. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Entry into Jerusalem, Giotto di Bondone, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.',
     '*Entry into Jerusalem*, Giotto di Bondone, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.'),
    ('Flight into Egypt, Giotto di Bondone, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.',
     '*Flight into Egypt*, Giotto di Bondone, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.'),
    ('It Is Finished (Consummatum Est), James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*It Is Finished (Consummatum Est)*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('Jacob Blessing the Sons of Joseph, Rembrandt, 1656. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Jacob Blessing the Sons of Joseph*, Rembrandt, 1656. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Jesus Teaches the People by the Sea, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*Jesus Teaches the People by the Sea*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('Jesus Unrolls the Book in the Synagogue, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*Jesus Unrolls the Book in the Synagogue*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('Judas Returning the Thirty Pieces of Silver, Rembrandt, 1629. Private collection. Public domain. Source: Wikimedia Commons.',
     '*Judas Returning the Thirty Pieces of Silver*, Rembrandt, 1629. Private collection. Public domain. Source: Wikimedia Commons.'),
    ('King David Playing the Harp among Angels, Hendrick ter Brugghen, 1628. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*King David Playing the Harp among Angels*, Hendrick ter Brugghen, 1628. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('King David in Prayer, Pieter de Grebber, c. 1635 to 1640. Public domain. Source: Wikimedia Commons.',
     '*King David in Prayer*, Pieter de Grebber, c. 1635 to 1640. Public domain. Source: Wikimedia Commons.'),
    ('La Visitation (1872) by Jules-Joseph Meynier',
     '*La Visitation* (1872) by Jules-Joseph Meynier'),
    ('Madonna with the Serpent, Caravaggio, 1606. Galleria Borghese, Rome. Public domain. Source: Wikimedia Commons.',
     '*Madonna with the Serpent*, Caravaggio, 1606. Galleria Borghese, Rome. Public domain. Source: Wikimedia Commons.'),
    ('Mary, 1898, by Henry Ossawa Tanner',
     '*Mary*, 1898, by Henry Ossawa Tanner'),
    ('Peter and John Healing the Cripple at the Gate of the Temple, Rembrandt, 1659. Etching. Public domain. Source: Wikimedia Commons.',
     '*Peter and John Healing the Cripple at the Gate of the Temple*, Rembrandt, 1659. Etching. Public domain. Source: Wikimedia Commons.'),
    ('Saint John the Baptist Pointing to Christ, Bartolomé Esteban Murillo, 1655. Art Institute of Chicago. Public domain. Source: Wikimedia Commons.',
     '*Saint John the Baptist Pointing to Christ*, Bartolomé Esteban Murillo, 1655. Art Institute of Chicago. Public domain. Source: Wikimedia Commons.'),
    ('Shepherd and Shepherdess in a Landscape, Abraham Bloemaert, 1627. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Shepherd and Shepherdess in a Landscape*, Abraham Bloemaert, 1627. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Simeon''s Song of Praise, Rembrandt, 1631. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*Simeon''s Song of Praise*, Rembrandt, 1631. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('Solomon Dedicates the Temple at Jerusalem, James Tissot, c. 1896 to 1902. The Jewish Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*Solomon Dedicates the Temple at Jerusalem*, James Tissot, c. 1896 to 1902. The Jewish Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('St John the Baptist Preaching in the Wilderness, Anton Raphael Mengs, 1760s. Museum of Fine Arts, Houston. Public domain. Source: Wikimedia Commons.',
     '*St John the Baptist Preaching in the Wilderness*, Anton Raphael Mengs, 1760s. Museum of Fine Arts, Houston. Public domain. Source: Wikimedia Commons.'),
    ('The Adoration of the Child, Gerard van Honthorst, c. 1619–20. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Adoration of the Child*, Gerard van Honthorst, c. 1619–20. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Adoration of the Kings, Hendrick ter Brugghen, 1619. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Adoration of the Kings*, Hendrick ter Brugghen, 1619. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Annunciation, Leonardo da Vinci, c. 1472. Uffizi Gallery, Florence. Public domain. Source: Wikimedia Commons.',
     '*The Annunciation*, Leonardo da Vinci, c. 1472. Uffizi Gallery, Florence. Public domain. Source: Wikimedia Commons.'),
    ('The Anxiety of Saint Joseph, James Tissot, 1886–1894',
     '*The Anxiety of Saint Joseph*, James Tissot, 1886–1894'),
    ('The Apostle Paul at his Writing Desk, Rembrandt, c. 1629–30. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Apostle Paul at his Writing Desk*, Rembrandt, c. 1629–30. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Ascension, Giotto, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.',
     '*The Ascension*, Giotto, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.'),
    ('The Ascension, Rembrandt, 1636. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Ascension*, Rembrandt, 1636. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Baptism of Christ, Aert de Gelder, c. 1710. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Baptism of Christ*, Aert de Gelder, c. 1710. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Baptism of Christ, Andrea del Verrocchio and Leonardo da Vinci, c. 1475. Uffizi Gallery, Florence. Public domain. Source: Wikimedia Commons.',
     '*The Baptism of Christ*, Andrea del Verrocchio and Leonardo da Vinci, c. 1475. Uffizi Gallery, Florence. Public domain. Source: Wikimedia Commons.'),
    ('The Baptism of Christ, Piero della Francesca, 1450s. National Gallery, London. Public domain. Source: Wikimedia Commons.',
     '*The Baptism of Christ*, Piero della Francesca, 1450s. National Gallery, London. Public domain. Source: Wikimedia Commons.'),
    ('The Brow of the Hill near Nazareth, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*The Brow of the Hill near Nazareth*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('The Corner Stone, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.',
     '*The Corner Stone*, James Tissot, 1886 to 1894. Brooklyn Museum, New York. Public domain. Source: Wikimedia Commons.'),
    ('The Coup de Lance, Peter Paul Rubens, c. 1615 to 1619. National Gallery, London. Public domain. Source: Wikimedia Commons.',
     '*The Coup de Lance*, Peter Paul Rubens, c. 1615 to 1619. National Gallery, London. Public domain. Source: Wikimedia Commons.'),
    ('The Creation of Adam, Michelangelo, c. 1511. Sistine Chapel, Vatican City. Public domain. Source: Wikimedia Commons.',
     '*The Creation of Adam*, Michelangelo, c. 1511. Sistine Chapel, Vatican City. Public domain. Source: Wikimedia Commons.'),
    ('The Creation of the World and the Expulsion from Paradise, Giovanni di Paolo, 1445. Tempera and gold on wood. Public domain. Source: The Metropolitan Museum of Art.',
     '*The Creation of the World and the Expulsion from Paradise*, Giovanni di Paolo, 1445. Tempera and gold on wood. Public domain. Source: The Metropolitan Museum of Art.'),
    ('The Crucifixion, Andrea Mantegna, 1457 to 1459. Louvre, Paris. Public domain. Source: Wikimedia Commons.',
     '*The Crucifixion*, Andrea Mantegna, 1457 to 1459. Louvre, Paris. Public domain. Source: Wikimedia Commons.'),
    ('The Denial of Peter, Rembrandt, 1660. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Denial of Peter*, Rembrandt, 1660. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Descent from the Cross, Rogier van der Weyden, before 1443. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.',
     '*The Descent from the Cross*, Rogier van der Weyden, before 1443. Museo del Prado, Madrid. Public domain. Source: Wikimedia Commons.'),
    ('The Destruction of the Temple of Jerusalem, Francesco Hayez, 1867. Gallerie dell''Accademia, Venice. Public domain. Source: Wikimedia Commons.',
     '*The Destruction of the Temple of Jerusalem*, Francesco Hayez, 1867. Gallerie dell''Accademia, Venice. Public domain. Source: Wikimedia Commons.'),
    ('The Disrobing of Christ (El Expolio), El Greco, 1577 to 1579. Toledo Cathedral. Public domain. Source: Wikimedia Commons.',
     '*The Disrobing of Christ (El Expolio)*, El Greco, 1577 to 1579. Toledo Cathedral. Public domain. Source: Wikimedia Commons.'),
    ('The Entombment of Christ, Caravaggio, 1603 to 1604. Vatican Pinacoteca, Vatican City. Public domain. Source: Wikimedia Commons.',
     '*The Entombment of Christ*, Caravaggio, 1603 to 1604. Vatican Pinacoteca, Vatican City. Public domain. Source: Wikimedia Commons.'),
    ('The Holy Trinity, Hendrick van Balen the Elder, 1620s. St James'' Church, Antwerp. Public domain. Source: Wikimedia Commons.',
     '*The Holy Trinity*, Hendrick van Balen the Elder, 1620s. St James'' Church, Antwerp. Public domain. Source: Wikimedia Commons.'),
    ('The Jewish Cemetery, Jacob van Ruisdael, 1654–55. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Jewish Cemetery*, Jacob van Ruisdael, 1654–55. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Kiss of Judas, Giotto, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.',
     '*The Kiss of Judas*, Giotto, 1304 to 1306. Scrovegni Chapel, Padua. Public domain. Source: Wikimedia Commons.'),
    ('The Liberation of St Peter, Gerard van Honthorst, c. 1616–18. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Liberation of St Peter*, Gerard van Honthorst, c. 1616–18. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Purification of the Temple, El Greco, c. 1600. National Gallery, London. Public domain. Source: Wikimedia Commons.',
     '*The Purification of the Temple*, El Greco, c. 1600. National Gallery, London. Public domain. Source: Wikimedia Commons.'),
    ('The Raising of Lazarus, Rembrandt, c. 1630–32. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Raising of Lazarus*, Rembrandt, c. 1630–32. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Raising of the Cross, Rembrandt, c. 1633. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Raising of the Cross*, Rembrandt, c. 1633. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Resurrection of Christ, Rembrandt, c. 1635–39. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Resurrection of Christ*, Rembrandt, c. 1635–39. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Return of the Prodigal Son, Rembrandt, c. 1668. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Return of the Prodigal Son*, Rembrandt, c. 1668. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Storm on the Sea of Galilee, Rembrandt, 1633. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Storm on the Sea of Galilee*, Rembrandt, 1633. Oil painting. Public domain. Source: Wikimedia Commons.'),
    ('The Taking of Christ, Caravaggio, 1602. National Gallery of Ireland, Dublin. Public domain. Source: Wikimedia Commons.',
     '*The Taking of Christ*, Caravaggio, 1602. National Gallery of Ireland, Dublin. Public domain. Source: Wikimedia Commons.'),
    ('The Tree of Jesse, Lambeth Bible, unknown English illuminator, 1140s. Lambeth Palace Library, London. Public domain. Source: Wikimedia Commons.',
     '*The Tree of Jesse*, Lambeth Bible, unknown English illuminator, 1140s. Lambeth Palace Library, London. Public domain. Source: Wikimedia Commons.'),
    ('The Wise and Foolish Virgins, Godfried Schalcken, c. 1700. Oil painting. Public domain. Source: Wikimedia Commons.',
     '*The Wise and Foolish Virgins*, Godfried Schalcken, c. 1700. Oil painting. Public domain. Source: Wikimedia Commons.');

UPDATE evidence
SET image_caption = (SELECT new FROM caption_titles WHERE old = evidence.image_caption)
WHERE image_caption IN (SELECT old FROM caption_titles);

UPDATE pictures
SET caption = (SELECT new FROM caption_titles WHERE old = pictures.caption)
WHERE caption IN (SELECT old FROM caption_titles);

-- The Pictures page rebuilds a caption from its details, so the description
-- that holds a whole caption takes the marks too.
UPDATE pictures
SET details = json_set(details, '$.description',
    (SELECT new FROM caption_titles WHERE old = json_extract(pictures.details, '$.description')))
WHERE CASE WHEN json_valid(details) THEN json_extract(details, '$.description') END
    IN (SELECT old FROM caption_titles);

DROP TABLE caption_titles;

-- One picture inside a blog body holds its own caption in the document JSON.
UPDATE blog_posts
SET blog_content = replace(blog_content,
    '"caption":"Christ with two disciples on the road to Emmaus (Luke 24:13–27), c. 1655."',
    '"caption":"*Christ with two disciples on the road to Emmaus* (Luke 24:13–27), c. 1655."')
WHERE instr(blog_content, '"caption":"Christ with two disciples on the road to Emmaus (Luke 24:13–27), c. 1655."') > 0;

UPDATE pictures SET caption = '*Christ with two disciples on the road to Emmaus* (Luke 24:13–27), c. 1655.'
WHERE caption = 'Christ with two disciples on the road to Emmaus (Luke 24:13–27), c. 1655.';

COMMIT;
