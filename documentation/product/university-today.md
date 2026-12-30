# What students and teachers deal with today

Read this when you design a feature and want to know which real problem it solves. Source: the team lead looked at the present university systems with a student account on 28 December 2026. Only the structure of the pages is described, no data of people.

Three web systems and a mobile app share the work: a Moodle site for courses, a portal for administrative services, an Open edX site for video lectures. Each has its own navigation, and one of them shows a different user name for the same person.

| What was seen | Why it hurts | What Examory does | Page |
|---|---|---|---|
| Midterm, endterm and final activities all open on one date and close on one date months later | The real deadline is known only from the teacher's messages | Deadlines belong to a week of the course calendar and are checked against the timetable; a course cannot be published with placeholder dates | [academic-model.md](academic-model.md) |
| The syllabus is an attached PDF | Weights, policies and the weekly plan cannot be searched, compared or used by the system | The syllabus is structured data, the PDF is generated from it | [academic-model.md](academic-model.md) |
| The weight column of the gradebook is empty, a category carries an internal name, the midterm appears twice | A student cannot work out the grade they still need | One grading scheme with weights and formula, visible to the student with an explanation of every number | [academic-model.md](academic-model.md) |
| The task is a DOCX attachment, without a rubric, criteria or defence information | Students learn the criteria after the work is graded | Every assignment shows its criteria, the points for the defence and for each part, and whether a defence is needed | [assignments.md](assignments.md) |
| Attendance is a list of lessons with present or absent. There is no way to send an excuse, and lessons on public holidays count | A student with a certificate goes from person to person | Excuse request with a document, decision by the dean's office, order number, automatic correction with a record | [excused-absence.md](excused-absence.md) |
| Admission to the final exam depends on the attendance percentage | A late correction can cost the exam | The percentage is recalculated from the attendance record at once, and the student sees what it depends on | [excused-absence.md](excused-absence.md) |
| Office hours are one line of text | Booking happens in messengers | Bookable office hours and defence slots | [defence-queue.md](defence-queue.md) |
| Certificates, appointments, FX exams and retakes are four separate forms in the portal | Nothing tells the student which form they need or what happens next | One request centre with a visible status | [excused-absence.md](excused-absence.md) |
| Lecture quizzes live on the video site and reach the gradebook later | Two places to check, unclear state | Lectures, quizzes and grades in one course page | [overview.md](overview.md) |
| The calendar of the portal was empty and the page reported a server error | Students build their own schedule | One calendar with lessons, deadlines, defences and office hours, with an iCalendar feed | [academic-model.md](academic-model.md) |
| The dashboard of the course site answered its first byte after about 1.1 seconds (one measurement) | Every click feels slow at the start of an exam | Performance budget with measurements in CI | [performance.md](../engineering/performance.md) |

Students already write private bots and scripts against these systems to get their timetable, deadlines and grades. Examory gives them an official way: documented API, MCP server and Telegram bot with limited rights, see [agents-and-bots.md](agents-and-bots.md).

Examory does not connect to the present university systems through undocumented interfaces. Imports use files or official integrations that the university has agreed to.
