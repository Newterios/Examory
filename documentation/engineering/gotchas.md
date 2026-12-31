# Traps that already cost time

Read this when something fails for no visible reason. One line per trap: what happens, why, what to do.

- `services/auth` compares the origin by host name: the web client must use `http://localhost:8000`, `127.0.0.1` answers 403 `origin_forbidden`.
- Port 8080 is Kafka UI in the Compose file, the gateway is on 8000.
- Changing passwords in `.env` does not change existing Docker volumes. Either put the old values back or recreate the volume, which deletes its data: ask first.
- A pull request that merges without text conflicts can still break the build: every Go service pins `golang.org/x/net` and others in its own `go.mod`. After merging the core run `go mod tidy` in each module.
- `govulncheck` turns red by itself when a new advisory appears. GO-2026-7052 needs `golang.org/x/net` 0.64.0 or later.
- The refresh token has no grace period: two browser tabs that refresh at once revoke the whole session.
- `quizzes` counts every saved answer after the first as a change of answer, and the anomaly model uses that number. A client that saves on every click creates false signals.
- A model directory created with a private umask cannot be read by user 10001 in the scorer container.
- The CI of November 2026 had no job for `web/` and `analytics/`: a green pull request says nothing about them.
- In zsh write `"${B}:path"`. In `"$B:s..."` the colon starts a modifier.
- `sed -i` on macOS needs an argument: `sed -i ''`.
- Files derived from EdNet are under CC BY-NC 4.0: fine for the thesis, not for a commercial product. The rest of the code is MIT.
- `kgo.Client.Close` waits for ever after a poll with `BlockRebalanceOnPoll`: call `CloseAllowingRebalance`. A service with such a consumer never stops by itself.
