-- Need: some map labels hold a point off the feature they name: on land for a
-- sea, away from a river's line, or at another spot than the ancient town.
-- Fix: give each the point of its row in api/scripts/map-places/, matched by
-- popular_name. It sets fixed values, so a second run changes nothing.
-- Run: deploy.sh applies numbered migrations and records this filename; a new
-- database gets the same points from database/schema.sql.

WITH points(popular_name, lat, lng, position_certainty) AS (
  VALUES
    ('Alpes', 46.58, 8.62, 'likely'),
    ('Antioch', 36.20066, 36.16532, 'sure'),
    ('Baetica', 37.5, -6, 'likely'),
    ('Beth-horon', 31.88583, 35.11417, 'sure'),
    ('Danubius', 46.30884, 18.92274, 'sure'),
    ('En-gedi', 31.46147, 35.3925, 'sure'),
    ('Gennesaret', 32.86056, 35.50722, 'likely'),
    ('Iberus', 42.00563, -1.50134, 'sure'),
    ('Jabbok', 32.18528, 35.75015, 'sure'),
    ('Leontes', 33.4886, 35.65633, 'sure'),
    ('Livias', 31.82556, 35.64444, 'likely'),
    ('Lower Galilee', 32.73333, 35.45, 'likely'),
    ('Lydda', 31.95091, 34.89307, 'sure'),
    ('Mediterranean Sea', 35, 18, 'likely'),
    ('Mount of Offence', 31.76923, 35.2411, 'likely'),
    ('Nabataea', 30.3286, 35.4419, 'likely'),
    ('Nilus', 27.99921, 30.84618, 'sure'),
    ('Orontes', 35.31162, 36.37268, 'sure'),
    ('Padus', 45.05777, 9.71093, 'sure'),
    ('Raetia', 47.36, 8.56, 'doubtful'),
    ('Rhenus', 49.97722, 7.87112, 'sure'),
    ('Rhodanus', 45.642, 5.68567, 'sure'),
    ('Serpents'' Pool?', 31.77183, 35.22642, 'doubtful'),
    ('Syria', 36.2, 36.15, 'likely'),
    ('Tagus', 39.79497, -5.13588, 'sure'),
    ('Tigris', 34.90106, 43.54407, 'sure'),
    ('Tyrrhenian Sea', 40, 12, 'likely'),
    ('UPPER CITY', 31.77519, 35.23214, 'likely'),
    ('Upper Galilee', 32.98333, 35.4, 'likely'),
    ('Yarmuk', 32.71817, 35.88781, 'sure')
)
UPDATE map_labels SET
  lat                = points.lat,
  lng                = points.lng,
  position_certainty = points.position_certainty
FROM points
WHERE map_labels.popular_name = points.popular_name;
