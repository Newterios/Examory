# Campus map

Read this when you work on finding a room, or when you collect data for the map.

Status: planned. It is the last feature of the diploma, owner Syrym. No code exists on main or in an open pull request. Nothing else in Examory waits for it.

## Goal

A student or guest who sees a room code finds the room without asking. Three questions get an answer: which building and floor, how to walk there from the entrance, and what happens in the room today.

## What it contains

| Part | Content |
|---|---|
| Search | by room code, first on the page. The map comes second |
| Room page | code, building, floor, photo, route in words, today's lessons |
| Floor plan | rooms, stairs, lifts, entrances, toilets |
| Route | from an entrance, or from another room, with a choice "without stairs" |

Lessons on the room page appear only after sign-in. Examory does not ask for or store the position of the user.

## Data the owner will supply

| Data | Form | Note |
|---|---|---|
| Buildings and floors | list with names in Kazakh, Russian and English | |
| Floor plans | drawing or scan for each floor | redrawn by us as GeoJSON |
| Rooms | code, floor, type, place on the plan | codes must match the timetable |
| Stairs, lifts, entrances, step-free doors | points on the plan | needed for the route without stairs |
| Photos of doors or corridors | without people | optional |
| Permission to publish | written answer of the university | technical and security rooms are left out |

Work starts when the plans and the permission are there. Until then the timetable shows the room code as text.

## Links from other pages

A room in the timetable gets an optional reference to the map (planned; the timetable itself is described in [academic-model.md](academic-model.md)). When it is filled, the room code becomes a link in the calendar, the lesson page, the [defence queue](defence-queue.md) and the exam page. A Telegram message about a changed room links to the lesson in Examory, and the lesson links to the map.

## Accessibility and speed

- Every route also exists as text, so the map picture is never the only source.
- Search, room list and text route work with a keyboard, a screen reader and without WebGL.
- Colour is never the only mark of a room type or a route.
- The page works at 360 px width and at 200 % zoom.
- Map code loads only on this route. The general budget is in [performance.md](../engineering/performance.md).

## Done when

1. Any room of the current timetable opens its page.
2. A person who does not know the building finds five chosen rooms with the text route alone.
3. The page passes the automated and manual accessibility checks in [testing.md](../engineering/testing.md).

Live position inside the building, room booking and occupancy are outside this task. Work items: see the [board](../../tasks/BOARD.md).
