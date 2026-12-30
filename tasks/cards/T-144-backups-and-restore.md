# T-144 Backups survive an attacker and a restore is proven every week

Owner: Aitbek. Phase: 6. Depends on: T-131. Size: L. YouTrack: LMS-188.

## Goal

Databases, files and keys have copies at a second place in Kazakhstan that production credentials cannot delete, and a weekly job proves that a working system can be built from them.

## Read

- `documentation/operations/platform.md` (recovery targets)
- `documentation/architecture/data.md` (sections Backup and Deletion)
- `documentation/operations/runbooks.md` (section Restore)
- `documentation/architecture/files.md`
- `documentation/architecture/decisions/ADR-014-files.md`
- `docs/02_requirements/technical_specification.md` (NFR-10, NFR-13)

## Do

1. Make a list of what has to come back: every PostgreSQL cluster with WAL, object storage of final buckets, wrapped file keys, OpenBao data and unseal procedure, Keycloak and OpenFGA data, notary log, ClickHouse, configuration outside Git. Kafka and Valkey are not backed up; write how their consumers continue.
2. PostgreSQL: base backups and WAL archive with the Barman Cloud plugin for CloudNativePG (researched version 0.16.0). WAL at least every 5 minutes, alert at 10 minutes. Encrypt before the data leaves the cluster.
3. Second place: a backup host in Kazakhstan that pulls copies and has file system snapshots. Production has no login there. Garage has no object lock, so do not build on it. A managed store with a tested object lock in the Kazakhstan region is the other option. Compare both in a short decision record and order nothing.
4. Separate the rights: the account that writes backups can neither delete nor shorten their life. The account that restores can only read. Two people are needed to change the retention of the backup place.
5. Files: copy objects by content digest and compare the list of digests with the database each day. The quarantine bucket has no copy.
6. Wrapped keys of personal files get an own store with a short history, not the long database backup, so that a deleted file stays closed (T-138).
7. Encryption keys of the backups are stored apart from them. Two people can recover them. Test this once with the real procedure and invented data.
8. Weekly job into an empty namespace: restore to a chosen time, start services against it, apply deletion records, compare row counts and hashes of a sample of answers and grades, verify the ledger against the last outside checkpoint, open ten files by digest, run a short student scenario. Then delete the namespace.
9. If the restored ledger is shorter than the last checkpoint, the job stops and names the signed recovery procedure of T-136. It never continues the chain silently.
10. Write measured RPO and RTO of each run into the metrics of T-133. Approved limits are 24 h and 4 h (NFR-13). Design targets are 5 minutes and 60 minutes for a lost site.
11. Conformance suite for the personal file store: run the suite of T-057 against a real bucket in the Kazakhstan region. Known open point: the documentation of Yandex Object Storage does not list a signed SHA-256 checksum, so check it and use the server-side hash when it is missing. Also check quotas (default 1,024 GB and 25 buckets per cloud in its documentation), lifecycle, versioning and least-privilege keys. The bucket and the account come from the owner.
12. Backups expire after 30 days. An expired copy is really gone, also in snapshots.
13. Replace the section Restore in the runbook with the commands that were run, and do one restore by a person who did not write it.

## Done when

- The weekly job runs by itself, and its last report shows measured RPO and RTO, equal hashes and a verified ledger. This fails today: no branch has backup or restore code.
- A test with all production credentials tries to delete, overwrite and shorten backups at the second place, and every try fails.
- A student deleted after the backup is not in the restored system.
- A damaged WAL file or a missing object makes the job fail loudly with the name of the item.
- The conformance report of the store is in the repository, or the card says that no bucket was provided and this check did not run.
- A second team member restores the system from the runbook alone, and the time is recorded.

## Do not

- Do not create provider accounts, buckets or servers without the owner's yes.
- Do not copy personal data abroad, also not encrypted.
- Do not restore over a running database.
- Do not count a backup that was never restored as proof.
- Do not use real student data in drills.
