-- The first extracted text of a submission is final; the object storage has no
-- conditional writes, so this row decides.
CREATE TABLE extracted_texts (
 submission_id uuid PRIMARY KEY,
 sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$')
);
