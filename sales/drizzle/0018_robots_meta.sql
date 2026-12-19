-- Visiteurs « Facebook » enregistrés avant le filtre des centres de données (2026-12-14 au 2026-12-19) : des robots
-- de Meta (aperçu des liens, vérification des publicités) partis des villes de ses centres de données, une seule page,
-- aucun compte. Ils faussaient l'onglet « Visiteurs en direct » du CRM.
DELETE FROM "site_pageviews" WHERE "visitor_id" IN (
  SELECT "id" FROM "site_visitors"
  WHERE "first_source" = 'Facebook' AND "user_id" IS NULL AND "pageviews" <= 1
    AND "first_seen_at" < '2026-12-21'
    AND "city" IN ('Prineville', 'Lulea', 'Luleå', 'Forest City', 'Clonee', 'Fort Worth', 'Boardman', 'Portland', 'Altoona', 'Odense', 'Los Lunas', 'Papillion', 'Henrico', 'New Albany', 'Huntsville', 'Eagle Mountain', 'Gallatin', 'Mesa', 'Kansas City', 'Stanton Springs', 'Sandston')
);--> statement-breakpoint
DELETE FROM "site_visitors"
  WHERE "first_source" = 'Facebook' AND "user_id" IS NULL AND "pageviews" <= 1
    AND "first_seen_at" < '2026-12-21'
    AND "city" IN ('Prineville', 'Lulea', 'Luleå', 'Forest City', 'Clonee', 'Fort Worth', 'Boardman', 'Portland', 'Altoona', 'Odense', 'Los Lunas', 'Papillion', 'Henrico', 'New Albany', 'Huntsville', 'Eagle Mountain', 'Gallatin', 'Mesa', 'Kansas City', 'Stanton Springs', 'Sandston');
