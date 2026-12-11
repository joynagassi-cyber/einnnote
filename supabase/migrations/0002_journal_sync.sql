-- Ajoute les carnets et leurs pages au schéma de synchronisation existant.
-- Les pages ont leur propre collection : deux pages d’un même carnet peuvent
-- ainsi être fusionnées indépendamment, sans écraser tout le carnet.

alter table engram.entities
  drop constraint if exists entities_collection_check;

alter table engram.entities
  add constraint entities_collection_check
  check (collection in (
    'projects', 'notes', 'questions', 'links', 'cards',
    'logs', 'vaults', 'zettel', 'mindmaps', 'progress',
    'journals', 'journalEntries'
  ));
