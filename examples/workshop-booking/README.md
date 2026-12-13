# Workshop booking

Seven people need seats and one more will join by video. Which room should the host book, and how early should they arrive?

The video course [A room for seven](https://thomasrohde.github.io/dmn-workbench/course/) follows this example step by step, in 8 minutes. The course page also has the transcript and three exercises with their answers. The workshop desk and its handbook are fictional.

Open this folder in DMN Workbench and select **workshop-booking.dmn**. Choose **7 in person, with video** in Tests. Follow the arrows from **Booking** to **Workshop plan**. Each node has a description in Focus. The notes on the map suggest a value to change or a rule to inspect.

In **Tests**, double-click the case name. Under **Inputs**, look for **Booking → people** and **video**. In the setup lab the input is called **Request**. To see the chosen room, click the value in that row's **Setup worksheet** column (**Worksheet** in the lab). Its first two fields are **People** and **Room**. For seven people they read **7** and **Studio**.

| Try this case | Room | Jobs in priority order | Setup time |
|---|---|---|---|
| 6 in person, in room only | Nook | None | 0 minutes |
| 7 in person, with video | Studio | Video, Tables | 25 minutes |
| 24 in person, with video | Hall | Video, Tables | 25 minutes |
| 25 in person, with video | Waitlist | None scheduled | 0 minutes |

At 25 people, compare **Setup worksheet** with **Workshop plan**. The worksheet still estimates 25 minutes. The plan schedules zero because the desk has to find a room first.

## Explore the three maps

| Open | Select | What to look for |
|---|---|---|
| [Workshop booking](workshop-booking.dmn) | **Desk instruction** in Split | A UNIQUE table returns two outputs, the action and its owner. Select the 24-person and 25-person cases to see the matching row change. |
| [Room directory](room-directory.dmn) | **Find rooms** | A business knowledge model takes one parameter. Its boxed context reads a relation of rooms, defines a function, filters the rows and uses **for** to return their names. With 7 guests, **some** rooms fit and **every** room fits is false. |
| [Setup policy lab](setup-policy.dmn) | **Worksheet**, then **Most urgent job** | Select **Both jobs** to see how the hit policy changes the answer. The decision service groups the ten tables behind a single callable result. |

Back on the main map, the **Room options** invocation shows how a named argument reaches the imported function. **Setup worksheet** calls the imported service. **Workshop plan** uses a boxed **if** to decide what to schedule. Open the data types to inspect the structured booking, headcount constraint, allowed room names and collection of room names.

## Read the hit policies

Leave **Both jobs** selected in the setup lab. Compare the following results in Focus, then switch to **Neither job** to inspect the default outputs.

| Policy | Decision | What happens when both rows match |
|---|---|---|
| FIRST | First listed job | Tables wins because its row is first. |
| PRIORITY | Most urgent job | Video wins because its value is first in the output priority list. |
| ANY | Kit needed | Both rows give true. They agree, so the result is true. |
| RULE ORDER | Checklist order | Tables, then Video, in the order of the rows. |
| OUTPUT ORDER | Urgency order | Video, then Tables, in priority order. |
| COLLECT | Job durations | Collects both durations, 10 and 15. Their positions carry no meaning. |
| COLLECT SUM, MIN, MAX, COUNT | Total minutes, Shortest job, Longest job, Job count | The total is 25 minutes, the shortest job is 10, the longest is 15, and there are 2 jobs. **Worksheet** uses a boxed list for the range `[10, 15]`. |

The seventh policy, UNIQUE, appears on the main map. Run the gap and overlap check on **Desk instruction**. Its true and false rows cover both possible values. In Coverage, open a rule to see which cases reached it and which handbook clause explains it. The source is the [workshop desk handbook](clause-list.md).

## Try both wizards

- **Booking worksheet.** Open Wizard → Preview on the main model. Enter 7 people, choose Yes to video, and select **Show my worksheet**. The host gets Studio and 25 minutes to prepare. The checklist starts with a 15-minute video test, then allows 10 minutes to arrange the tables. Each row says how to check the work. Use **Print worksheet** for a paper copy or **Download worksheet** for Markdown. Try 25 people to see the desk's waitlist handoff.
- **Guided kit check.** Open Wizard → Preview on **setup-policy.dmn**. Enter 7 and the guide immediately says to bring the kit. Go back and enter 6. Now it asks about video because that answer can change the result. The guide reads the same **Kit needed** table you inspected in Focus.

The main model has 22 saved bookings. The setup lab has four cases covering every combination of its two jobs. Run each model's tests in the test rail. In an assistant-connected Workbench, try asking why the two matching rows produce different answers under FIRST and PRIORITY. To practise proposal review, ask for a wording change to a map note and inspect the proposed difference.

The [printable model documentation](workshop-booking.docs.html) and [booking diagram](workshop-booking.diagram.svg) are included for use outside the app. Build HTML file in either Wizard view produces a standalone questionnaire.

To try the same booking decision from an agent, build its APM skill with the command `dmn` (the npm package `@trohde/dmn`). Run the commands in this folder. The package includes both imports and the 22 booking cases.

```sh
npm install -g @trohde/dmn
dmn build workshop-booking.dmn --target apm --decision "Workshop plan" --out workshop-booking-apm
node workshop-booking-apm/.apm/skills/workshop-booking/scripts/decide.mjs check
```

In a clone of the repository, `node packages/wizard-cli/dist/cli.mjs` (after `npm run build`) is the same command as `dmn`.
