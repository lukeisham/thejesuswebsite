-- Need: the record on the unnamed guards at the tomb cites Matthew 28:4, which
-- tells of the guards on the morning of the resurrection, so it belongs to
-- Sunday. It was filed under Saturday's watch.
--
-- Fix: move the record to the Sunday resurrection period. The era is the same
-- for both periods, so it does not change. The offsets are kept: a zero x
-- offset stays centred in the period, and the y offset is a height on the
-- axis, which does not depend on the period.
--
-- The guard on the old period makes a second run change nothing.
--
-- Run: deploy.sh applies it once and records this filename.

UPDATE evidence
SET timeline_period = 'PassionSundayResurrection'
WHERE slug = 'unnamed-guards-at-the-tomb'
  AND timeline_period = 'PassionSaturdayWatch';
