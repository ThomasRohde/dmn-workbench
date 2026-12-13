// The video course "A room for seven": the files, the chapters and the transcript.
// The video, its captions and the transcript were made with DMN Workbench 1.28.1. The practice model is the
// worked example examples/workshop-booking. When the video is made again, change the files in public/course/,
// the cover in src/assets/course/ and the times and the text here. The times are in seconds from the start.

export const course = {
  title: 'A room for seven',
  video: 'course/a-room-for-seven.mp4',
  captions: 'course/a-room-for-seven.vtt',
  /** The length of the video, in seconds. */
  seconds: 501,
  /** The version of DMN Workbench in the video. */
  version: '1.28.1',
  example: 'workshop-booking',
};

/** A chapter: its title, its start and the lines of the narration, each with its start. */
export interface Chapter { title: string; start: number; lines: [number, string][]; }

export const chapters: Chapter[] = [
  {
    title: 'A room for seven',
    start: 0,
    lines: [
      [0, 'Seven people need seats. Someone else will join by video. Which room would you book, and how early should you arrive?'],
      [7.047, 'In DMN Workbench, we can trace that answer to a rule, test the limits, and give the host a printable checklist.'],
      [13.847, 'DMN stands for Decision Model and Notation. On this screen, the map shows what each decision needs.'],
      [20.447, 'Open Layout and choose one view at a time. This gives the map and each table more space.'],
      [26.013, 'Hide the test cases for a moment and open Map. Use Fit to see the whole diagram.'],
      [31.347, 'Start at the rounded box called Booking. This is input data. Count the host among the seven people who need chairs.'],
      [38.48, 'Follow the arrow to Room options. This decision reads the headcount and calls a function in the room directory.'],
      [45.047, 'At the top, Host worksheet shows the result for this booking. Studio seats the group, and setup takes twenty-five minutes.'],
    ],
  },
  {
    title: 'Read a test case',
    start: 52.783,
    lines: [
      [52.48, 'Show all twenty-two cases. Each row describes one booking. The columns show what the decisions returned.'],
      [59.447, 'Double-click the first case to see its inputs. On the left, people is seven and video is yes.'],
      [65.08, 'On the right, the test expects Studio and Hall as the two possible rooms. An expectation tells the test what to check.'],
      [72.18, 'Close the case and click the eleven values in Setup worksheet. This opens the complete result.'],
      [78.147, 'Look at the two lists. The checklist starts with tables, but the host needs to set up video first. We will see why shortly.'],
      [85.347, 'Switch to FEEL, the expression language in DMN. Braces group named fields. Square brackets hold lists, such as the two job durations.'],
    ],
  },
  {
    title: 'Trace the rule at the room limit',
    start: 94.283,
    lines: [
      [93.98, 'Close the viewer and hide the cases. Select Desk instruction on the map, then open Focus to read its table.'],
      [101.113, 'Read across the green row. When any room fits, the action is Book, and the host takes responsibility.'],
      [107.147, 'The letter U means Unique. At most one row may match. The table check also tells us there are no gaps here.'],
      [113.88, 'Each small bar below selects a case. Here we have twenty-four people with video. The largest room still fits.'],
      [120.68, 'Now try twenty-five. The input switches to false. Rule two sends the request to the waitlist and makes the desk responsible.'],
      [128.58, 'Follow the link to Workshop plan. Read the two if expressions. With no room available, the plan schedules no jobs and zero minutes.'],
      [136.647, 'Choose the first case again. For seven people, the plan takes the jobs and minutes from Setup worksheet.'],
    ],
  },
  {
    title: 'Make a mistake and diagnose it',
    start: 143.15,
    lines: [
      [142.847, 'Return to Desk instruction. Imagine we gave the desk every booking, even when a room fits. How many cases would change?'],
      [150.48, 'Select the first owner cell. Press Enter, replace the quoted word Host with Desk, and press Enter again.'],
      [156.847, 'Workbench runs the cases again. Eighteen fail. The four waitlist cases still pass because they use the other rule.'],
      [163.813, 'Open the difference. Compare the owner with the expected value. This tells us which field changed inside the result.'],
      [170.713, 'Close the comparison and choose Undo. The owner returns to Host. All twenty-two cases pass again.'],
      [177.047, 'Run tests once more. Keep the expected values tied to the handbook. Changing them to match a mistake would hide the problem.'],
    ],
  },
  {
    title: 'Check coverage and review a proposal',
    start: 184.616,
    lines: [
      [184.313, 'Open Coverage. Eighteen cases reach the first rule and four reach the second. Both rules have a source in the handbook.'],
      [191.913, 'Filter for items that need attention. An empty list means the checks found nothing missing. It cannot prove the handbook is correct.'],
      [199.713, 'Clear the filter. Click Rule two to return to its exact row. This is a useful route from a review back to the editor.'],
      [206.747, 'Here is a sample assistant proposal for the same change. The banner predicts eighteen failures. The saved model is still intact.'],
      [214.68, 'Choose Review. One changed cell affects three decisions in each of eighteen cases. That makes fifty-four changed results.'],
      [222.08, 'Close the review and reject the proposal. Accept would put the change in the editor. Accept and save would also write the files.'],
      [229.747, 'Use Export to share the diagram or the documentation. Save the diagram as a vector image so it stays sharp when enlarged.'],
      [237.513, 'Save the documentation as an HTML file. A reviewer can open it in a browser and read the decisions alongside their rules.'],
    ],
  },
  {
    title: 'Follow an imported function',
    start: 245.983,
    lines: [
      [245.68, 'Back in the editor, open Imports. The main model uses two other files. Rooms supplies the room search and setup supplies the work plan.'],
      [254.413, 'Open the room directory. Its Find rooms function is a business knowledge model. The same calculation can serve several decisions.'],
      [262.447, 'Read the catalogue like a small table. Nook seats six, Studio seats twelve, and Hall seats twenty-four.'],
      [268.58, 'The function called fits compares seats with people. A filter keeps rooms with enough seats. Seven removes Nook from the list.'],
      [276.047, 'The for expression returns the names. Some asks whether at least one room fits. Every asks whether they all fit.'],
      [282.913, 'Click the file name and open setup policy. This model provides a decision service. Other models can ask it for the complete worksheet.'],
    ],
  },
  {
    title: 'Compare hit policies',
    start: 291.483,
    lines: [
      [291.18, 'Select the fourth test case. Seven people need tables, and a remote guest needs video. Both conditions are true.'],
      [298.447, 'Press Control K and find First listed job. Each dash accepts any value in that column. Both rows match this booking.'],
      [306.08, 'First returns the result of the earliest matching row. Tables wins because its rule comes first.'],
      [312.213, 'Find Most urgent job. Priority uses the order of the allowed outputs. Video comes first in that list, so it wins from row two.'],
      [320.547, 'Kit needed uses Any. Both rules return true. This works because every matching rule agrees on the result.'],
      [327.38, 'Checklist order keeps both jobs, in the order of the rules. Read the explanation under the table.'],
      [333.113, 'Urgency order keeps both jobs too, but sorts the results by priority. This is the order the host will follow.'],
      [340.08, 'Open Task card. Each job has a duration and a way to check that the work is complete.'],
      [345.88, 'Total minutes uses Collect with Sum. One host does both jobs, so ten minutes for tables plus fifteen for video makes twenty-five.'],
      [354.047, 'Switch to six people with no video. Neither rule matches. The default output supplies zero minutes.'],
    ],
  },
  {
    title: 'Try a guided wizard',
    start: 360.85,
    lines: [
      [360.547, 'Open Wizard. The preview is on the left. The sidecar on the right supplies the wording and links the page to the model.'],
      [367.68, 'Enter seven and choose Next. The host needs tables, so the guide already knows to bring the kit. It skips the video question.'],
      [375.08, 'Go back and try six. This time tables are ready. Whether we need the kit now depends on video.'],
      [380.947, 'Choose No. The room is ready. These two paths test whether a question appears only when its answer matters.'],
    ],
  },
  {
    title: 'Build the booking form',
    start: 387.45,
    lines: [
      [387.147, 'Use the file name to return to workshop booking. Open Wizard for the main model. This time we have a form.'],
      [393.813, 'Find the decision named Host worksheet near the top of the sidecar. The model calculates the answer. The sidecar chooses what to display.'],
      [401.813, 'Click the title in the preview. The editor highlights the line that supplies those words. This is a quick way to find text you want to change.'],
      [409.947, 'Start the form. It asks for the people who need seats and whether anyone will join by video.'],
      [415.313, 'Enter seven. Select Yes for video, then choose Show my worksheet.'],
      [419.513, 'The headline shows Studio, seven people and twenty-five minutes. Check these values against the first case we opened.'],
      [426.713, 'Save this run as a test case. Workbench uses the current results as expectations. Check them against the policy before you keep them.'],
      [434.813, 'We already have this booking, so undo the duplicate. In your own model, use Save to keep a new case with the other tests.'],
      [441.813, 'Choose Build HTML file. Workbench writes the wizard beside the model. The resulting file can run on its own in a browser.'],
    ],
  },
  {
    title: 'Use the finished worksheet',
    start: 450.216,
    lines: [
      [449.913, 'Here is the actual file we just built. Let us try the difficult booking first. What happens when we need twenty-five seats?'],
      [457.68, 'Start the form. Enter twenty-five and select Yes for video. This group exceeds the largest room by one person.'],
      [464.647, 'The desk owns the request. Allocation is pending and setup is on hold. The host has no work scheduled yet.'],
      [471.58, 'Go back and change only the headcount to seven. Leave video on and show the worksheet again.'],
      [477.18, 'We have Studio, and the host should arrive twenty-five minutes early. Look at the checklist below the booking details.'],
      [483.747, 'Test the video link first. A remote participant must see and hear the room. Then arrange a seat at a table for everyone.'],
      [491.147, 'Use Print worksheet for a paper copy. For practice, try twelve people and then thirteen. The room should change from Studio to Hall.'],
    ],
  },
];

/** "m:ss" for a time in seconds. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
