# Entity relationships
User -> sessions, contacts, membership, sent messages and receipts.
Conversation -> members and messages. Message -> receipts and reactions.
See diagrams/ERD.mmd. Schema implemented as Alembic revision 0001; all eight tables and relationships verified. See DATABASE.md for exact columns, indexes and cascade rules.
