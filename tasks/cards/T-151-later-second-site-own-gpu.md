# T-151 Later: second site, own GPU cards and hardware keys

Owner: Aitbek. Phase: 7. Depends on: T-131, T-136. Size: L. YouTrack: LMS-198.

## Goal

The infrastructure work after the diploma is split into cards that one session each can finish. This card builds nothing itself: its result is the child cards and a recorded answer for each start condition. Requirements: FR-251.

## Read

- `documentation/operations/platform.md` (recovery targets, secrets)
- `documentation/architecture/overview.md` (table "Later, with a trigger")
- `documentation/security/grade-ledger.md`
- `documentation/architecture/files.md` and `documentation/ml/modal.md`
- `tasks/TEMPLATE.md`

## Do

1. Ask the owner about the start condition of each part below. Write the answer and its date into the history entry. An open answer means that the part keeps the status `later`.
2. Write one child card per part from `tasks/TEMPLATE.md`. Take the next free number on `tasks/BOARD.md`, phase 7, and name this card as the origin. Check versions and prices again on that day: the ones below were read on 28 December 2026.
3. Card "Second site in Kazakhstan". Start: the first real course or a signed recovery target, and a contract that the owner signs. Needs also T-132, T-134 and T-144.
   - Create the second cluster from Git. Add CloudNativePG replica clusters for every PostgreSQL cluster in `documentation/architecture/data.md`, copies of the object storage and Kafka mirroring.
   - A person decides about the switch. Fencing keeps the old primary read-only. No cluster is stretched between two cities, and the sites are never both active.
   - Ledger: the copy may miss the last minute, while the notary has already sealed those entries. The switch compares the ledger with the notary's copy, replays missing entries and only then opens publishing.
   - Public traffic may switch by health checks at Cloudflare. Private files, gradebook and medical documents switch on the path inside Kazakhstan.
   - Checks: a full drill with measured loss at most 5 minutes and recovery at most 60 minutes (targets), and a test in which both sites try to write and one is refused.
4. Card "OpenBao and short-lived credentials". Start: production cluster exists. Needs T-145.
   - OpenBao 2.7.4 with External Secrets, dynamic PostgreSQL credentials per service, transit keys, audit log, unseal and rotation runbooks. External Secrets 3.0.0 states tests on Kubernetes 1.37 only, so test it on the cluster version.
   - Decide in a decision record who holds the recovery keys and name the seal used until a hardware module exists.
   - Credentials of `exam` are issued before the exam window and outlive it. OpenBao is never on the path of saving an answer.
   - Checks: a rotation during load loses no save, answers are saved while OpenBao is stopped, one person alone cannot open the emergency access, a signature from before the rotation still verifies, no static service token is left in the cluster.
5. Card "Training and inference on own H200 cards". Start: the cards are there, and it is written down who owns them and that they stand in Kazakhstan. Needs T-114 and T-127.
   - Install the training image from the same lock file as on Modal. The launcher `examory-ml` gets a local queue and writes the same run record. vLLM serves the models of the gateway from T-127.
   - Order: repeat one Modal run, then inference on student data, then training on consented data, then the 100-million behaviour model with three seeds.
   - Checks: Modal and local run of one configuration agree within the spread of the seeds. Network rules let no student data leave the node, proven by a refused outside call.
   - If the cards never come, close the part. Functions that need them stay off for real data.
6. Card "Hardware keys and post-quantum signatures". Start: the OpenBao card is done, and the university says whether graders need hardware keys.
   - Connect a hardware security module through PKCS#11. In current OpenBao documentation this seal is an external plugin.
   - Add ML-DSA-65 beside Ed25519 for ledger checkpoints only. Join a public witness network when it no longer calls itself experimental.
   - Checks: the root key cannot be exported, both signatures verify, a receipt from before the change still verifies, a checkpoint with one wrong signature is refused.
7. Card "Course material from Cloudflare R2". Start: measured traffic or latency shows the need. Needs T-067 and T-134.
   - Material stays in Kazakhstan by default. A copy goes to R2 only after the teacher marks the file as free of personal data. Names or student ids from the course roster in the extracted text raise a warning.
   - A Worker checks the grant on every request and reads the cache by content hash. Removing the mark deletes the copy and clears the cache. Video has no design yet and gets its own card.
   - Checks: the second request is a cache hit and still checks the grant, an expired grant gets 403 on a cached file, a submission or an unmarked file is refused at write time.
8. Add the rows to the board: owner Aitbek, status `later` or `todo`, dependencies as named above. Update the trigger table in `documentation/architecture/overview.md` when an answer changed it.

## Done when

- `tasks/cards/` holds one card for each of the five parts, and each row on the board names its dependencies. This fails today: only this card exists.
- Each child card has at least one check that fails before its work starts.
- `node scripts/ai/check.mjs` passes.
- The history entry holds the five start conditions with answer or "open", and the date.

## Do not

- Do not order hardware, a second site, an account or a paid plan. Each needs the owner's yes in the chat.
- Do not write server addresses, provider contracts or key holders into the public repository.
- No personal data on R2, Modal or a second site outside Kazakhstan.
- Do not start building inside this card, and do not delay a diploma task for it.
