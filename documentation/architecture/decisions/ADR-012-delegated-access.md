# ADR-012: Delegated access

Read this when you open a route for an AI agent, the command line, the bot or the Mini App.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The access token in open pull request #31 has one audience, a role and a group. It has no client, actor or scope.

## Context

Students already use private scripts with their full password. An official way needs narrower rights than the web session. A token without a client name cannot tell a teacher at the screen from a program that holds the teacher's token. A community server for Canvas published [an advisory](https://github.com/vishalsachdev/canvas-mcp/security/advisories/GHSA-hmr8-mvr2-mvw5): hidden text in course content could make a teacher's assistant leak data or change grades.

## Decision

- MCP, CLI, Mini App and bot get tokens with their own audience, the client, an `act` claim and explicit scopes.
- Every service refuses such tokens until a route opts in by name.
- Grade writes, attendance writes, attempts, risk signals and question banks never opt in. No scope for them exists.
- A client token is exchanged for a short token for one service. It is never passed on.
- There are two MCP servers, `mcp-student` and `mcp-teacher`, as separate programs built with the official Go SDK. The student program contains no teacher tool.
- Teacher tools only draft change sets (ADR-011).
- Course content closes for these clients during a student's own attempt and during a supervised session. The services enforce this lock.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Pass the user's web token to the services | Forbidden by the MCP specification; one leak opens everything |
| One MCP server with tool lists by role | One fault shows teacher tools to students |
| Tools generated from the OpenAPI files | Exposes too much and weakens the list of allowed tools |
| Rules in tool descriptions | A description controls nothing |
| Lock for the whole quiz window | A quiz that is open for a week would close the course for a week |

## Consequences

- A stolen agent token cannot reach a grade, also when an MCP server is taken over.
- Each new route needs a decision and a test with every token type.
- The channel claim limits programs. It does not prove that a person is present; a passkey does.
- The lock cannot stop an assistant that drives the student's own browser, and it cannot remove what was read earlier.
- An AI client usually runs abroad. The user consents before the first use, and teacher tools return no student names or texts.
- The exchange adds load to `identity`, so tokens are cached per grant and service until shortly before they expire.

## When to revisit

When Keycloak supports client metadata documents and resource indicators as stable features, or when the MCP specification changes its rules for authorization.

Related: [agents-and-bots.md](../../product/agents-and-bots.md), [access.md](../../security/access.md).
