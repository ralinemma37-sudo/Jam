-- Limite upload audio créations : 100 Mo (bucket Storage `creations`).

UPDATE storage.buckets
SET file_size_limit = 104857600
WHERE id = 'creations';
