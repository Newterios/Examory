# Requirements: public site and campus map

Read this when you build or test a page that everybody can open, visibility in search engines and AI tools, public proofs or the campus map.

Status: every requirement on this page is planned; nothing exists on main or in an open pull request. Design: [visibility.md](../../web/visibility.md), [campus-map.md](../campus-map.md). Reason: [ADR-020](../../architecture/decisions/ADR-020-public-and-app-hosts.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed targets unless a source is named.

The map is the last feature of the diploma, owner Syrym. In its tables "must" means: required once the map is released.

## Public site

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-398 | must | visitor | `public-site` shall run on its own host, and every page of the application shall need a sign-in and ask search engines not to list it. | A crawler finds `noindex` on every answer of all other hosts, also on errors and files. |
| FR-399 | must | visitor | `public-site` shall explain the product, the documentation, the API and the connection of MCP, command line tool and Telegram in Kazakh, Russian and English. | Each page exists in three languages that link to each other. |
| FR-400 | must | visitor | Each public page shall be complete without JavaScript. | The text of the page is the same with scripts switched off. |
| FR-401 | must | visitor | `public-site` shall offer a sitemap, language links, structured data and a Markdown form of the documentation. | Search engines and the AI crawlers named in [visibility.md](../../web/visibility.md) can read every public page. |
| FR-402 | must | visitor | `public-site` shall state what a risk signal is, how good the detectors are and what is not measured. | Every number links to its source; simulated results are called simulated. |
| FR-403 | must | system | `public-site` shall contain no data of students and names of staff only with their permission. | A scan of the build for names from the test lists finds nothing. |
| FR-404 | should | visitor | `public-site` shall show the course catalogue and approved syllabi when the university agrees. | The switch is off in a new installation; a syllabus page has weights and weeks as text. |
| FR-405 | should | teacher, dean's office | `public-site` shall show a news item only when its author marks it as public. | A withdrawn item disappears from the edge within 30 seconds (target). |
| FR-406 | should | visitor | `public-site` shall check a receipt of a submission or grade without showing a name or a grade. | A valid receipt gives "valid" and its date; a changed one gives "not valid". |
| FR-407 | should | visitor | Examory shall offer a demo with invented data that is separate from the real system. | The demo is reset every night, and its accounts are refused by the real system. |
| FR-408 | should | visitor | A status page outside the platform shall show whether the main functions work. | It stays available while the platform is switched off, and shows no data about people. |
| FR-409 | must | visitor | `public-site` shall publish the privacy notice with purposes, storage periods and contact. | The version shown equals the version that the consent record names. |
| FR-410 | should | system | `public-site` shall measure visits and speed without storing a user, a full address or an IP address. | The stored records contain none of these fields. |

## Campus map

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-411 | must | student, visitor | `public-site` shall find a room by its code from the first field of the map page. | Any room of the current timetable is found by its code. |
| FR-412 | must | student, visitor | `public-site` shall give each room a page with code, building, floor and the route in words. | A person who does not know the building finds five chosen rooms with the text alone. |
| FR-413 | must | student, visitor | `public-site` shall show a floor plan with rooms, stairs, lifts and entrances. | The page works at 360 px and at 200 % zoom, also without WebGL. |
| FR-414 | must | student, visitor | `public-site` shall offer a route without stairs. | The route uses only lifts and doors marked as step-free. |
| FR-415 | should | student | `web` shall show the lessons of a room only after sign-in. | A visitor sees the room without lessons. |
| FR-416 | must | student | `web` shall link the room code in the timetable, defence queue and exam page to the room page. | A room without a place on the map stays plain text and appears in a report. |
| FR-417 | must | system | The map shall leave out technical and security rooms and be published only with the written permission of the university. | The list of excluded types is checked before each publication. |
| FR-418 | must | student, visitor | The map shall neither ask for nor store the position of the user. | The browser never asks for the location. |
| FR-419 | could | student | `web` shall let a signed-in person report a wrong room or route. | The report reaches the owner of the map data without a public comment. |

## Changes to the present specification

The present specification has no public pages and no map. FR-5 changes in one point: approved syllabi and news can be public when the university and the author agree (FR-404, FR-405). Native mobile applications stay outside the scope; the web client works on phones.

Acceptance scenario: AC-24 in [specification.md](../specification.md).
