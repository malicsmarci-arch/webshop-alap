-- A kitöltés azonosítója egyedi: ugyanaz a kitöltés csak egy ajánlatkérést hozhat létre.
-- A meglévő sorokban az érték NULL (több NULL megengedett az egyedi indexben).
ALTER TABLE "QuoteRequest" ADD COLUMN "draftToken" TEXT;

CREATE UNIQUE INDEX "QuoteRequest_draftToken_key" ON "QuoteRequest"("draftToken");
