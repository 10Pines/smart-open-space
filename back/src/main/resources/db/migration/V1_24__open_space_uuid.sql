ALTER TABLE open_space
    ADD COLUMN uuid UUID;

UPDATE open_space
SET uuid = gen_random_uuid();

ALTER TABLE open_space
    ALTER COLUMN uuid SET NOT NULL;

ALTER TABLE open_space
    ADD CONSTRAINT uc_openspace_uuid UNIQUE (uuid);

-- Default a nivel base de datos: si se hace rollback de la app (la entidad anterior
-- no conoce `uuid`), los INSERT de open_space siguen funcionando.
ALTER TABLE open_space
    ALTER COLUMN uuid SET DEFAULT gen_random_uuid();
