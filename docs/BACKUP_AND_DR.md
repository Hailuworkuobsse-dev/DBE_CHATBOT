# Backup and disaster recovery (Phase B)

## Systems of record

| Component | Role | Backup approach |
|-----------|------|-----------------|
| MySQL | Source of truth (users, knowledge metadata, chunks, audit) | Daily logical dump + binlog/PITR in production |
| Qdrant | Derived vector index | Rebuild from MySQL approved chunks (`POST /ingestion/reindex`) |
| MinIO/S3 | Original uploaded files | Versioning + bucket replication |
| Redis | Queue / cache | Ephemeral — jobs can be re-queued from PENDING/FAILED |

## Recovery objectives (pilot targets)

- **RPO:** ≤ 24 hours for pilot; tighten for production banking deployment
- **RTO:** ≤ 4 hours to restore API + DB + reindex vectors

## MySQL backup (example)

```bash
docker exec <mysql_container> mysqldump -udbe -pdbe_local_password dbe_chatbot > backup-$(date +%F).sql
```

Restore:

```bash
mysql -udbe -p dbe_chatbot < backup-YYYY-MM-DD.sql
```

## Qdrant rebuild

Vectors are disposable:

1. Ensure MySQL restored and API up
2. As ADMIN: `POST /api/v1/ingestion/reindex`
3. Confirm `GET /api/v1/health`

## MinIO

Enable versioning on `dbe-knowledge` in production. Replicate to a second region/bucket if required by policy.

## Drill checklist (quarterly)

1. Restore MySQL backup to a staging instance
2. Point staging `DATABASE_URL` at restored DB
3. Run migrations if needed
4. Reindex Qdrant
5. Smoke-test staff login, retrieval, and one grounded answer
6. Record elapsed time vs RTO
