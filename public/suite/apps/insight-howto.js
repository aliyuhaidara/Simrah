/* Simrah's own additions to the Insight Studio guide: a longer walk through it, and the whole guide as a PDF.
   tools/suites/build.mjs does not write this file. After changing it or insight-guide.js, run
   python3 tools/insight-guide-pdf.py to make the PDF again. */
(() => {
  const G = window.GUIDE;
  if (!G) return;
  const pdf = '<p><a class="btn go" href="/suite/apps/insight-studio-guide.pdf" download="Insight Studio - How to use.pdf">Download the guide (PDF)</a></p>';
  const start = G.find((x) => x.id === 'start');
  if (start) start.body = pdf + start.body;
  const after = (id, ...more) => G.splice(G.findIndex((x) => x.id === id) + 1, 0, ...more);

  after('start', {
    id: 'around', title: 'Finding your way', group: 'Start here', body: `
<p>Insight Studio is worked from left to right: <b>Start</b>, <b>Prepare</b>, <b>Analyse</b>, <b>Present</b> and <b>Guide</b>. On a phone these are the buttons at the bottom. On a computer they are the menu at the side.</p>
<table><tr><td><b>Prepare</b></td><td>Import data, Clean data, Combine tables, Connect data.</td></tr>
<tr><td><b>Analyse</b></td><td>Tell Insight, Explore, Findings, Forecast, Statistics, Audit tests, 3D view.</td></tr>
<tr><td><b>Present</b></td><td>Dashboard, Presentation, Report.</td></tr></table>
<p>Not sure where to go? Type what you want to do in the box on the Start page, for example <i>compare sales by branch</i>, and press <b>Find it</b>.</p>`,
  }, {
    id: 'file', title: 'Get your file ready', group: 'Start here', body: `
<p>A tidy file saves most of the cleaning. Before you import:</p>
<ul><li>Put one heading above each column, and use a different name for each.</li>
<li>Keep one record on each row, such as one sale, one loan or one customer.</li>
<li>Put one kind of thing in a column: dates in one, amounts in another.</li>
<li>Format account, phone and ID numbers as <b>Text</b> in Excel, so that leading zeros stay.</li>
<li>Remove the password if the file has one.</li></ul>
<p>Totals and title lines do not have to be deleted. Insight Studio looks for them and says what it left out.</p>
<h4>A good layout</h4>
<table><tr><td><b>Date</b></td><td><b>Branch</b></td><td><b>Product</b></td><td><b>Amount</b></td></tr>
<tr><td>05/01/2026</td><td>Main</td><td>Group loan</td><td>150000</td></tr>
<tr><td>06/01/2026</td><td>Market</td><td>SME loan</td><td>420000</td></tr></table>`,
  }, {
    id: 'example', title: 'A worked example', group: 'Start here', body: `
<p>You have a list of loan repayments with <i>Date, Branch, Officer, Product</i> and <i>Amount</i>, and management wants to see how each branch is doing.</p>
<ol><li><b>Prepare, Import data.</b> Press <b>Choose files</b> and pick the file. Check the number of rows and columns shown.</li>
<li>Press <b>Clean this data</b>. Under <b>Suggested fixes</b>, accept those you agree with, for example one spelling for each branch name.</li>
<li><b>Analyse, Explore.</b> Set <b>Measure</b> to the total of Amount and <b>Group by</b> to Branch. Press <b>Add to dashboard</b>.</li>
<li>Change <b>Group by</b> to Date, by month, to see the trend. Add this chart too.</li>
<li><b>Findings.</b> Read what stands out, and the line <i>Before you rely on it</i>. Add the useful ones.</li>
<li><b>Present, Dashboard.</b> Put the charts in order and give each a title that says what it shows.</li>
<li><b>Presentation.</b> Press <b>Make the slides</b>, choose a design, then <b>Send it out</b> as PowerPoint or PDF.</li>
<li>Under <b>Settings</b>, press <b>Save project file</b> so that next month you only replace the data.</li></ol>`,
  });

  G.push({
    id: 'trouble', title: 'When something goes wrong', group: 'Help', body: `
<table><tr><td><b>What you see</b></td><td><b>What to do</b></td></tr>
<tr><td>The file will not open</td><td>Save it again without a password, as .xlsx or .csv.</td></tr>
<tr><td>A phone stops on a big file</td><td>Use CSV instead of Excel, close other apps, or open it on a computer.</td></tr>
<tr><td>The total is too large</td><td>Look for closing totals in the rows, and after combining tables check whether rows were repeated.</td></tr>
<tr><td>A column will not add up</td><td>On Clean, change how the column is read to a number.</td></tr>
<tr><td>Months are in the wrong place</td><td>On Clean, change the column to <i>Date, month first</i>.</td></tr>
<tr><td>The question box does not understand</td><td>Use the words in your column headings, or set Measure and Group by yourself.</td></tr>
<tr><td>Your work is gone</td><td>Work is kept in this browser on this device. Open your saved project file.</td></tr></table>
<h4>Before you send figures to anyone</h4>
<ul><li>Compare one total with the source.</li><li>Check that the dates cover the period you mean.</li><li>Read the notes left under the table and the last slide.</li></ul>`,
  });
})();
