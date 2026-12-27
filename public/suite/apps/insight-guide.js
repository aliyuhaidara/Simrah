
/* The guide. Every page has one entry, so the Guide button always opens the right place. */
window.GUIDE = [
  { id: 'start', title: 'Your first analysis', group: 'Start here', body: `
<p>This takes about ten minutes with one Excel or CSV file.</p>
<ol><li><b>Import</b> your file. Insight Studio finds the headings and works out which columns hold numbers, dates and names.</li>
<li><b>Clean</b> it. Accept the fixes you agree with. Your original file is never changed.</li>
<li><b>Explore</b>. Choose what to measure and how to group it, or type a question such as <i>monthly sales by branch</i>. Press <b>Add to dashboard</b> on charts worth keeping.</li>
<li><b>Findings</b> lists what stands out. Add the useful ones too.</li>
<li><b>Presentation</b> turns the dashboard into slides you can show, print or open in PowerPoint.</li></ol>
<p>Short of time? Press <b>Prepare it for me</b> on Dashboard or Presentation. Insight Studio chooses the charts and findings and builds the slides. Read the last slide: it says what to check first.</p>
<h4>Next month</h4><p>Go to Import and press <b>Replace with a newer file</b>. Every fix, chart and slide is worked out again from the new file.</p>` },
  { id: 'house', title: 'From Audit House', group: 'Prepare', house: 1, body: `
<p>Each engagement has its own work space here, so one client's figures never mix with another's.</p>
<ol><li>Press <b>Start an engagement</b> and give the client and the period.</li><li>Open <b>From Audit House</b>. It lists the general journal, balances, the client's journals, trial balance, sampling list, evidence and findings that already hold records. Bring in the ones you need. A copy is made, and nothing is changed in the other pages.</li><li>Work on them under <b>Audit tests</b>, <b>Statistics</b> or <b>Tell Insight</b>.</li><li>Under a result, send the items to <b>Evidence matching</b>, or press <b>Record a finding</b> so it reaches the findings register.</li></ol>
<p>In a journal, <b>Amount</b> holds the debit side, so a total is not counted twice.</p>` },
  { id: 'import', title: 'Import data', group: 'Prepare', body: `
<p>Bring in Excel, OpenDocument, CSV, JSON or a zip of them, a table in a PDF, a clear photo of a table, or cells copied from a spreadsheet. Files are read on your device and are not uploaded.</p>
<ol><li>Drop the file on the page, or press <b>Choose files</b>.</li><li>If a workbook has several sheets, each filled sheet becomes its own table.</li><li>Read the notes under the table. They say if lines above the headings or a closing total were left out.</li><li>Type in <b>Find</b> to search every row, and press a heading to sort by it.</li></ol>
<h4>Very large files</h4><p>A computer opens about a million rows. A phone opens a few hundred thousand, less if it has little memory. A million rows saved as Excel takes about half a minute; CSV is much quicker.</p>
<h4>Common questions</h4>
<p><b>My file will not open.</b> Files with a password must be saved again without it.</p>
<p><b>Account or phone numbers lost their zeros.</b> Excel removes them before Insight Studio sees the file. Format that column as Text in Excel, then export again.</p>
<p><b>Dates are wrong.</b> Dates like 03/04/2026 are read as 3 April. On Clean, change the column to <i>Date, month first</i>.</p>` },
  { id: 'connect', title: 'Connect data', group: 'Prepare', body: `
<p>Bring figures straight from the service that collects them, and refresh them with one press. Insight Studio only reads. It cannot change or delete anything there.</p>
<ol><li>Choose the service and fill in what it asks for.</li><li>Choose the form, sheet or indicators to bring in.</li><li>Next time, open the connection and press <b>Refresh now</b>. Your fixes, charts and slides are worked out again.</li></ol>
<table><tr><td><b>Google Sheets</b></td><td>In Google Sheets press Share, set it to <i>Anyone with the link can view</i>, then paste the link here. Google Forms answers arrive in a sheet too.</td></tr><tr><td><b>KoboToolbox</b></td><td>Your API key is in KoboToolbox under Account settings, Security. Choose the server you sign in to.</td></tr><tr><td><b>DHIS2</b></td><td>The address you use to sign in, with a username or a personal access token. Then choose indicators, places and periods.</td></tr><tr><td><b>ODK Central and Ona</b></td><td>Your email address or username, and your password or token.</td></tr><tr><td><b>Any web address</b></td><td>A link that gives CSV, Excel or JSON, with a key if it needs one.</td></tr></table>
<h4>Your keys</h4><p>Keys and passwords are locked on the server and are never shown again. Give Insight Studio an account that can only view, where the service offers one.</p>
<p><b>A sheet shared with everyone who has the link can be read by anyone who gets that link.</b> Do not share names, phone numbers or health records that way.</p>` },
  { id: 'clean', title: 'Clean data', group: 'Prepare', body: `
<p>Fix problems before they reach a chart. Each fix is saved as a step you can switch off, remove or repeat.</p>
<ol><li>Start with <b>Suggested fixes</b>. Press the button on each one you agree with.</li><li>Use <b>Add a step</b> for anything else: filters, blanks, new columns.</li><li>Check <b>Steps</b>. Each line says how many rows or values it changed.</li></ol>
<h4>Formulas</h4><p>Put column names in square brackets.</p>
<table><tr><td><code>[Quantity] * [Price]</code></td><td>Multiply two columns</td></tr><tr><td><code>ROUND([Amount] * 7.5 / 100, 2)</code></td><td>7.5% of an amount, to 2 decimals</td></tr><tr><td><code>IF([Amount] > 100000, "Large", "Normal")</code></td><td>Label each row</td></tr><tr><td><code>BLANK([Discount], 0)</code></td><td>Use 0 where a value is missing</td></tr></table>
<p>You can also use ABS, MIN, MAX, YEAR and MONTH.</p>` },
  { id: 'combine', title: 'Combine tables', group: 'Prepare', body: `
<p><b>Match</b> adds columns from a second table, for example customer names onto invoices. <b>Stack</b> puts tables with the same columns under one another, for example twelve monthly files.</p>
<h4>Why Insight Studio stops to ask</h4><p>If one invoice has three payments, a plain match repeats the invoice three times and your sales total becomes too large. Insight Studio counts this first and offers <b>Add them up</b>, which keeps one row for each invoice.</p>
<ol><li>Choose the main table. Its rows stay as they are.</li><li>Choose the table to bring in, and the column that identifies the same record in both.</li><li>Read the check, then press <b>Create combined table</b>.</li></ol>` },
  { id: 'tell', title: 'Tell Insight', group: 'Analyse', body: `
<p>Say what you need in your own words, for example <i>compare sales by branch, show what drives late payment, and make five slides for the board</i>.</p>
<ol><li>Type what you need and press <b>Do it for me</b>.</li><li>Read the plan and the results. Every figure is worked out by the built-in engine from your rows.</li><li>Press <b>Add all to the dashboard</b>, <b>Make the presentation</b> or <b>Make the report</b>.</li></ol>
<h4>What the AI sees</h4><p>The AI chooses the charts and tests and writes the sentences. It does not work out your figures, and a sentence with a number that is not in your results is left out. When AI is off, Insight Studio matches your words to your columns by itself.</p>` },
  { id: 'explore', title: 'Explore', group: 'Analyse', body: `
<p>Ask one question at a time and see it as a chart or a table.</p>
<ol><li>Type a question that uses your column names, or set <b>Measure</b> and <b>Group by</b> yourself.</li><li>Use <b>Split by</b> to compare a second detail.</li><li>Press a bar to see the rows behind it.</li><li>Press <b>Add to dashboard</b> to keep the chart.</li></ol>
<h4>Which chart?</h4><p><b>Bars</b> compare names. A <b>line</b> shows change over time. <b>Stacked columns</b> show parts of a total. <b>Dots</b> show if two numbers move together. <b>One number</b> is for a headline.</p>
<p>The question box matches words to your columns. It does not use AI, so it needs the words that appear in your headings.</p>` },
  { id: 'findings', title: 'Findings', group: 'Analyse', body: `
<p>Insight Studio checks the measure you choose for changes, concentration, unusual values and links, and puts the strongest first.</p>
<p>Each finding is arithmetic on your data, not an opinion. The line marked <b>Before you rely on it</b> says what to check.</p>
<h4>How unusual values are found</h4><p>Each value is compared with the middle value and the normal spread around it. Because it does not use the average, one very large figure cannot hide the others.</p>` },
  { id: 'forecast', title: 'Forecast', group: 'Analyse', body: `
<p>Projects a total forward. Insight Studio tries several methods on periods you already know, and uses the one that missed by least.</p>
<ol><li>Choose the measure and date.</li><li>Leave out the last period if it is not finished.</li><li>Read the usual miss. If it is high, use the range and not the single line.</li></ol>
<p>The shaded band is where about 8 in 10 outcomes should fall if the future behaves like the past. It cannot know about new prices, policies or customers.</p>` },
  { id: 'stats', title: 'Statistics', group: 'Analyse', body: `
<p>Start from the question, not the name of the method. Choose what you want to know, choose the columns, then press <b>Work it out</b>. The answer comes first in plain words, then the picture, then the figures behind it.</p>
<table><tr><td>Do groups differ?</td><td>Compares the averages, with the range each one is likely to be in</td></tr><tr><td>Are two answers linked?</td><td>Compares two columns of words, such as sex and reply</td></tr><tr><td>What moves together?</td><td>Shows every pair of numbers at once</td></tr><tr><td>What moves a number?</td><td>Regression: the effect of each column while the others are held still</td></tr><tr><td>What makes "yes" more likely?</td><td>The chances of a yes or no, such as paid or not paid</td></tr><tr><td>What matters most?</td><td>Ranks the columns by how much they help to predict</td></tr><tr><td>Which rows belong together?</td><td>Puts similar rows into groups. <b>Add as a column</b> keeps the group names</td></tr><tr><td>Can fewer measures do?</td><td>Shows which measures say the same thing</td></tr><tr><td>Which rows do not belong?</td><td>Lists rows that are unlike the rest, for a closer look</td></tr><tr><td>How long until it happens?</td><td>Time to payment or to repair, counting those still waiting</td></tr></table>
<h4>Before you rely on it</h4><p>Things that move together do not prove that one causes the other. With few rows the likely range is wide, and the page says so.</p>` },
  { id: 'tests', title: 'Audit tests', group: 'Analyse', body: `
<ul><li><b>Entries to look at.</b> Finds round sums, weekends, repeats, missing numbers and amounts just under a limit. The reasons are listed beside each entry.</li><li><b>First digit test.</b> Compares your amounts with the pattern that natural amounts follow, known as Benford's law. Use it on long lists of amounts that nobody sets, not on prices or salaries.</li><li><b>Choose a sample.</b> Monetary unit sampling: larger items have a larger chance. Keep the start number, because the same number gives the same sample again.</li><li><b>Unusual entries.</b> Finds odd combinations of account, amount and person.</li></ul>
<p>A high score is a reason to ask, not proof that something is wrong.</p>` },
  { id: 'solid', title: '3D view', group: 'Analyse', body: `
<p>See three details at once. Drag to turn the picture, and point at a bar or dot to read it.</p>
<ol><li>Choose what goes <b>Across</b>, in <b>Depth</b> and in <b>Height</b>.</li><li>Press <b>Straighten</b> to return to the first view.</li><li><b>Add to dashboard</b> keeps it for your slides, and <b>Save picture</b> gives you an image.</li></ol>
<p>In 3D a bar at the back can look smaller than it is. When exact comparison matters, use the flat chart in Explore.</p>` },
  { id: 'dashboard', title: 'Dashboard', group: 'Present', body: `
<p>Every chart you keep, in one place.</p><ul><li><b>Filter</b> the whole dashboard by one column, such as a branch.</li><li>Use the arrows to change the order, and <b>Wide</b> to give a chart the full width.</li><li>Press the title to rename it. A good title says what the chart shows, such as <i>Kano leads sales</i>.</li></ul>
<p>The filter is for viewing. Slides and the report always use all the rows.</p>` },
  { id: 'present', title: 'Presentation', group: 'Present', body: `
<ol><li>Press <b>Make the slides</b>. You get a cover, the main figures, one slide for each dashboard chart, and where the figures came from.</li><li>Choose a <b>Design</b>. Harbour, Savanna, Plum and Plain suit paper and projectors. Boardroom is dark, for a screen.</li><li>Change the title, the points and the arrangement of each slide on the right.</li><li>Press <b>Present</b> to show it, or <b>Send it out</b> for a file.</li></ol>
<table><tr><td><b>PowerPoint</b></td><td>Charts stay as charts, so a colleague can edit them. 3D and statistics go in as pictures</td></tr><tr><td><b>PDF</b></td><td>One slide on each page</td></tr><tr><td><b>Web page</b></td><td>One file that opens in any browser, with no internet</td></tr></table>` },
  { id: 'report', title: 'Report', group: 'Present', body: `
<p>A written report. A reviewer can follow each figure back to its file and to every fix you made.</p>
<ol><li>Choose <b>what kind of report</b>: full report, board paper, audit working paper, survey report or one-page brief.</li><li>Fill in the title, who it is for and your summary. <b>Write the words for me</b> drafts them from your own results. Read them before you send them.</li><li>Choose which sections to include, then press <b>Send it out</b> for PDF, Word or Excel.</li></ol>` },
  { id: 'project', title: 'Saving, sharing and privacy', group: 'Help', body: `
<p>Your work is saved in this browser on this device. Clearing browser data removes it, so save a <b>project file</b> for anything important.</p>
<ul><li><b>Settings, Save project file</b> keeps the data, steps, charts and slides together. A colleague can open it in their own Insight Studio.</li><li>A project file contains your data. Share it as carefully as the original.</li><li><b>Settings, Clear this project</b> removes everything from this device.</li></ul>` },
  { id: 'words', title: 'Words used here', group: 'Help', body: `
<table><tr><td><b>Table</b></td><td>One imported sheet or file</td></tr><tr><td><b>Measure</b></td><td>The number you add up or average</td></tr><tr><td><b>Group by</b></td><td>The column that makes the bars, such as Branch</td></tr><tr><td><b>Middle value</b></td><td>Half are above it and half below. Also called the median</td></tr><tr><td><b>Step</b></td><td>One saved cleaning action</td></tr><tr><td><b>Usual miss</b></td><td>How far a forecast method was out, on average, on past periods</td></tr></table>` }
];
