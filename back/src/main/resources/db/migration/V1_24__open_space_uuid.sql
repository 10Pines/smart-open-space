ALTER TABLE open_space
    ADD COLUMN uuid UUID;

UPDATE open_space
SET uuid = gen_random_uuid();

ALTER TABLE open_space
    ALTER COLUMN uuid SET NOT NULL;

ALTER TABLE open_space
    ADD CONSTRAINT uc_openspace_uuid UNIQUE (uuid);
