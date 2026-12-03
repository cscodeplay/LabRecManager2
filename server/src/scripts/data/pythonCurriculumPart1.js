// Part 1 of Foundational Python Curriculum: Units 1 through 7
// Structured pedagogical content + multi-modal exercises without external board labels.

function buildTheoryJson({
  summary,
  content,
  keyConcepts,
  steps,
  syntaxAnatomy,
  conceptMindMap,
  commonMistakes,
  tips,
  miniCheckpoints,
  animStages
}) {
  return JSON.stringify({
    summary,
    content,
    keyConcepts,
    steps,
    syntaxAnatomy,
    conceptMindMap,
    commonMistakes,
    cbseTips: tips,
    miniCheckpoints,
    animStages
  });
}

function makeCardStage(title, subtitle, icon, narration, codeBlock, highlightLabel, highlightValue) {
  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return {
    title,
    subtitle,
    icon,
    narration,
    renderScene: `<div class="w-full flex flex-col md:flex-row items-center justify-center gap-4">
  <div class="p-4 rounded-xl bg-slate-950 border-2 border-indigo-500 shadow-xl space-y-2 w-72">
    <div class="text-[11px] font-bold uppercase tracking-wider text-indigo-300 border-b border-slate-800 pb-1">${esc(title)}</div>
    <pre class="p-2.5 bg-slate-900 rounded-lg font-mono text-xs text-cyan-300 whitespace-pre-wrap">${esc(codeBlock)}</pre>
  </div>
  <div class="text-xl text-indigo-400">➔</div>
  <div class="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/60 text-center w-60 space-y-1">
    <div class="text-[11px] font-bold uppercase text-emerald-300">${esc(highlightLabel)}</div>
    <div class="font-mono text-xs text-white font-semibold">${esc(highlightValue)}</div>
  </div>
</div>`
  };
}

const unitsPart1 = [
  // =========================================================================
  // UNIT 1: PROBLEM-SOLVING METHODOLOGY
  // =========================================================================
  {
    unitNumber: 1,
    title: 'Problem-Solving Methodology',
    expectedHours: 3.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Learn the disciplined engineering workflow before writing Python code: analyzing a problem, applying the Input-Process-Output (IPO) model, decomposing complex tasks, designing finite step-by-step algorithms, writing pseudocode, drawing standard flowcharts, coding, testing, debugging, and verifying logic using dry-run trace tables.',
      content: `# Unit 1: Problem-Solving Methodology

Strong programmers do not jump directly to typing syntax. They solve the problem logically on paper first so the code reflects a sound design.

---

## 1. Understanding and Analysing a Problem
Before writing any logic, read the specification carefully to answer:
- **What is the goal?** (Exact expected result and format)
- **What constraints exist?** (Allowed number ranges, zero-division risk, negative values, case sensitivity)
- **What edge cases could fail?** (Empty input, \`0\`, negative values, equal numbers)

---

## 2. Identifying Inputs and Outputs (IPO Model)
Every computation transforms **Inputs** into **Outputs** through a defined **Process**:

\`\`\`
+-------------------+      +---------------------+      +--------------------+
|   INPUT (Data)    | ---> |  PROCESS (Logic)    | ---> |   OUTPUT (Result)  |
| e.g. P, R, T      |      | SI = (P * R * T)/100|      | SI and Amount      |
+-------------------+      +---------------------+      +--------------------+
\`\`\`

---

## 3. Breaking Down a Problem & Decomposition
Large problems become manageable when broken into smaller, independent sub-problems (**top-down decomposition**). For example, an invoice generator decomposes into:
1. Read item prices & quantities
2. Calculate subtotal and tax
3. Apply discount rules
4. Format and print the final receipt

---

## 4. Algorithm Development
An **algorithm** is a finite, unambiguous, step-by-step procedure to solve a problem. Every valid algorithm must satisfy five properties:
| Property | Meaning |
|---|---|
| **Input** | Zero or more well-defined inputs supplied externally |
| **Output** | Produces at least one clear output |
| **Definiteness** | Every instruction is crystal clear and unambiguous |
| **Finiteness** | Terminates after a finite number of steps |
| **Effectiveness** | Each step is basic enough to execute accurately |

---

## 5. Pseudocode
**Pseudocode** expresses logic in structured plain English blended with control keywords, independent of any programming language syntax:

\`\`\`text
BEGIN
    INPUT length, width
    COMPUTE area = length * width
    COMPUTE perimeter = 2 * (length + width)
    PRINT area, perimeter
END
\`\`\`

Common keywords: \`INPUT / READ\`, \`COMPUTE / SET\`, \`IF ... THEN ... ELSE ... ENDIF\`, \`WHILE ... DO ... ENDWHILE\`, \`FOR ... TO ...\`, \`PRINT / DISPLAY\`.

---

## 6. Flowcharts & Standard Flowchart Symbols
A **flowchart** is a graphical blueprint of control flow connected by arrows (**flowlines**).

| Shape | Standard Symbol Name | Purpose | ASCII Representation |
|---|---|---|---|
| **Oval / Pill** | **Terminal** | Marks \`Start\` and \`Stop\` | \`(  Start  )\` / \`(  Stop  )\` |
| **Parallelogram** | **Input / Output** | Reads inputs or prints outputs | \`/ INPUT N /\` |
| **Rectangle** | **Process** | Assignment or arithmetic work | \`[ sum = sum + x ]\` |
| **Diamond** | **Decision** | Condition with Yes/No branches | \`< x > 0 ? >\` |
| **Arrows** | **Flowlines** | Shows execution direction | \`---->\` |
| **Small Circle** | **Connector** | Joins broken paths on a page | \`( A )\` |

### ASCII Flowchart Example: Largest of Two Numbers
\`\`\`text
        (  Start  )
             |
             v
       / INPUT A, B /
             |
             v
       <  A > B ?  >---- No ----> [ max = B ]
             |                       |
            Yes                      |
             v                       |
        [ max = A ]                  |
             |                       |
             +--------->+<-----------+
                        |
                        v
                  / PRINT max /
                        |
                        v
                   (  Stop  )
\`\`\`

---

## 7. Coding, Testing & Debugging
- **Coding:** Translating validated pseudocode or flowchart into target language syntax (e.g., Python).
- **Testing:** Running the program against **normal**, **boundary** (0, 1, maximum limits), and **invalid** test cases to verify correctness against expected outputs.
- **Debugging:** Locating, isolating, and fixing defects discovered during syntax checking or testing.

---

## 8. Dry Runs and Trace Tables
A **dry run** means manually stepping through an algorithm line-by-line while recording every variable update in a **trace table** before touching the computer.

Example code to dry-run for \`n = 4\`:
\`\`\`python
s = 0
for i in range(1, 5):
    s = s + i
print(s)
\`\`\`

**Trace Table:**
| Step / Iteration | \`i\` | Condition \`i < 5\` | \`s\` (after update) |
|---|---|---|---|
| Init | — | — | \`0\` |
| 1 | \`1\` | True | \`1\` |
| 2 | \`2\` | True | \`3\` |
| 3 | \`3\` | True | \`6\` |
| 4 | \`4\` | True | \`10\` |`,
      keyConcepts: [
        { title: 'IPO Analysis Model', explanation: 'Always separate inputs (what comes in), process (formulas/conditions), and outputs (what prints) before coding.', codeExample: '# Input: P, R, T\n# Process: SI = (P * R * T) / 100\n# Output: SI' },
        { title: 'Flowchart Standard Shapes', explanation: 'Terminal uses Oval, I/O uses Parallelogram, Computation uses Rectangle, and Branching uses Diamond.', codeExample: '(Start) -> /INPUT x/ -> <x%2==0?> -> /PRINT Even/ -> (Stop)' },
        { title: 'Dry-Run Trace Tables', explanation: 'Tracking variables row-by-row exposes off-by-one loop boundaries and uninitialized accumulator errors early.', codeExample: 's = 0\nfor i in range(1, 4): s += i  # s becomes 1, 3, 6' }
      ],
      steps: [
        { num: 1, title: 'Analyse Problem & IPO', badge: 'IPO Phase', desc: 'List all required inputs, exact expected outputs, and boundary constraints.', snippet: 'Input: length, breadth | Output: area, perimeter' },
        { num: 2, title: 'Decompose into Subtasks', badge: 'Design Phase', desc: 'Break the problem into small sequential and conditional operations.', snippet: '1. Read dims  2. Compute formulas  3. Format print' },
        { num: 3, title: 'Draft Pseudocode & Flowchart', badge: 'Blueprint Phase', desc: 'Draw standard Terminal, Parallelogram, Rectangle, and Diamond blocks connected with arrows.', snippet: 'INPUT l, b -> COMPUTE area = l * b -> PRINT area' },
        { num: 4, title: 'Dry Run with Trace Table', badge: 'Verification', desc: 'Hand-execute sample and boundary inputs step-by-step before translating to Python.', snippet: 'l=5, b=3 => area=15, perimeter=16' }
      ],
      syntaxAnatomy: [
        { token: '( Start/Stop )', role: 'Terminal Symbol (Oval)' },
        { token: '/ INPUT /', role: 'I/O Symbol (Parallelogram)' },
        { token: '[ x = a + b ]', role: 'Process Symbol (Rectangle)' },
        { token: '< cond ? >', role: 'Decision Symbol (Diamond)' },
        { token: '--->', role: 'Control Flowline Arrow' }
      ],
      conceptMindMap: {
        icon: '🧭',
        label: 'Problem-Solving Methodology',
        branches: [
          { title: '1. Analysis & IPO', nodes: ['Identify Inputs & Outputs', 'Spot edge cases & constraints', 'Modular Decomposition'] },
          { title: '2. Design Tools', nodes: ['Algorithms (Finite & Definite)', 'Pseudocode (Structured English)', 'Standard Flowchart Shapes'] },
          { title: '3. Implementation', nodes: ['Translate flowchart to code', 'Dry-run trace tables', 'Verify before running'] },
          { title: '4. Quality Assurance', nodes: ['Normal & boundary testing', 'Isolate logical bugs', 'Iterative Debugging'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Writing code immediately without dry-running boundaries',
        wrongCode: '# Formula bug undetected without trace\navg = a + b / 2',
        whyFails: 'Without an IPO check and trace run, operator precedence splits division from sum (a + (b/2)).',
        rightTitle: 'Verify formula in pseudocode and trace table first',
        rightCode: '# Dry run a=10, b=20 -> (10+20)/2 = 15.0\navg = (a + b) / 2',
        whyWorks: 'Hand-tracing catches off-by-one counts, wrong grouping, and missing variable initializations before coding.'
      }],
      tips: [
        'In flowcharts, a Decision Diamond always has one incoming arrow and two labeled outgoing branches (True/Yes and False/No).',
        'A Rectangle holds computations/assignments only—never put INPUT or PRINT inside a Rectangle.',
        'Trace tables should include every variable updated inside loops so off-by-one bounds stand out clearly.',
        'An algorithm must terminate in finite steps; infinite loops violate definiteness/finiteness.'
      ],
      miniCheckpoints: [
        {
          id: 'u1_cp1',
          question: 'Which standard flowchart symbol is used strictly for reading inputs and displaying outputs?',
          options: ['Rectangle', 'Diamond', 'Parallelogram', 'Oval'],
          correctOption: 2,
          explanation: 'Parallelogram represents Input/Output operations, Rectangle is Process, Diamond is Decision, and Oval is Start/Stop Terminal.'
        },
        {
          id: 'u1_cp2',
          question: 'Why do developers build a dry-run trace table before coding complex loops?',
          options: ['To speed up CPU clock speed', 'To inspect variable values step-by-step and catch logic/boundary bugs early', 'To compile Python into binary machine code', 'To replace testing permanently'],
          correctOption: 1,
          explanation: 'A dry-run trace table simulates execution manually to reveal accumulator, condition, or off-by-one errors before execution.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Identify IPO', 'Inputs -> Process -> Outputs', '📥', 'Separate what the user supplies from the computation and printed answer.', 'Input: P=1000, R=5, T=2\nProcess: SI = (P*R*T)/100', 'Outputs', 'SI=100.0, Total=1100.0'),
        makeCardStage('Stage 2: Flowchart Design', 'Visual control path', '🔷', 'Connect Oval, Parallelogram, Process Rectangle, and Decision Diamond shapes.', '(Start) -> /INPUT P,R,T/\n[SI = P*R*T/100] -> (Stop)', 'Branch Check', '1 entry -> True/False exit'),
        makeCardStage('Stage 3: Dry-Run Table', 'Simulate values row by row', '📋', 'Record variable states on paper for each iteration before typing Python.', 'Step 1: i=1, s=1\nStep 2: i=2, s=3', 'Verified Invariant', 's == i*(i+1)//2')
      ]
    }),
    exercises: [
      {
        title: 'IPO Model & Standard Flowchart Symbols',
        description: 'Identify the correct standard flowchart shape and algorithmic property for designing structured solutions.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Differentiate flowchart symbols (Terminal, I/O, Process, Decision) and properties of an algorithm.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'A student is drawing a flowchart to check whether a number N entered by the user is divisible by 5. Which sequence of flowchart symbols should be used in order for: (1) Starting, (2) Reading N, (3) Checking N % 5 == 0, and (4) Computing q = N // 5?',
          codeSnippet: '# Steps to map:\n# 1. Start program\n# 2. Read N from user\n# 3. Check if N % 5 == 0\n# 4. Calculate q = N // 5',
          options: [
            'Oval -> Rectangle -> Parallelogram -> Diamond',
            'Oval -> Parallelogram -> Diamond -> Rectangle',
            'Parallelogram -> Oval -> Diamond -> Rectangle',
            'Rectangle -> Parallelogram -> Oval -> Diamond'
          ],
          correctOption: 1,
          explanation: 'Start uses an Oval (Terminal), Reading N uses a Parallelogram (I/O), Checking N % 5 == 0 uses a Diamond (Decision), and computing q = N // 5 uses a Rectangle (Process).'
        },
        hints: ['Start/Stop always uses an Oval.', 'Comparisons/conditions use a Diamond.'],
        xpReward: 15
      },
      {
        title: 'Pseudocode Completion: Sum & Average of N Numbers',
        description: 'Complete the missing pseudocode keywords and accumulator update for finding the sum and average of `N` input numbers.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Translate IPO decomposition into structured pseudocode.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `BEGIN
    __BLANK_1__ n
    SET total = 0
    FOR count = 1 TO n DO
        INPUT val
        SET total = __BLANK_2__
    ENDFOR
    COMPUTE avg = total / __BLANK_3__
    PRINT total, avg
END`,
          blanks: [
            { id: 1, expected: ['INPUT', 'READ'], hint: 'Pseudocode keyword to read count n from user' },
            { id: 2, expected: ['total + val', 'total+val'], hint: 'Accumulate val into total' },
            { id: 3, expected: ['n'], hint: 'Divide total by total count of values' }
          ],
          explanation: 'Pseudocode reads n with INPUT/READ, adds each val to total (total + val), and computes avg = total / n.'
        },
        hints: ['Look at how variables total and val are named in the loop.'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace Table: Repeated Subtraction Division',
        description: 'Trace the values of `rem` and `q` after **each iteration** of the `while` loop below (there are **3** loop iterations; click `+ Add Step Row` if fewer rows appear).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Execute a manual dry run using a structured trace table.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `rem = 17
d = 5
q = 0
while rem >= d:
    rem = rem - d
    q = q + 1`,
          tableHeaders: ['Iteration', 'rem >= d', 'rem (after)', 'q (after)'],
          expectedRows: [
            ['1', 'True', '12', '1'],
            ['2', 'True', '7', '2'],
            ['3', 'True', '2', '3']
          ],
          explanation: 'Starting at rem=17, d=5, q=0: Iter 1 -> rem=12, q=1; Iter 2 -> rem=7, q=2; Iter 3 -> rem=2, q=3. On check 4, 2 >= 5 is False so loop ends.'
        },
        hints: ['On iteration 1, 17 >= 5 is True so rem becomes 17 - 5 = 12 and q becomes 1.'],
        xpReward: 25
      },
      {
        title: 'Assertion-Reason: Decomposition & Debugging',
        description: 'Evaluate the Assertion and Reason statements on modular decomposition and testing vs debugging.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Distinguish problem decomposition, testing, and debugging clearly.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Breaking a large program into smaller sub-tasks (decomposition) simplifies testing and debugging.',
          reason: 'Each smaller component has clear inputs and outputs, making it easier to isolate defects and write targeted test cases.',
          correctOption: 0,
          explanation: 'Both A and R are true, and isolating smaller sub-tasks directly explains why decomposition makes testing and debugging simpler.'
        },
        hints: ['Ask whether R explains why decomposition helps testing and debugging.'],
        xpReward: 20
      },
      {
        title: 'IPO Implementation: Simple Interest & Total Amount',
        description: 'Apply problem decomposition and IPO design in Python.\n\n**Problem:** Read three space-separated integers or floats? Read **three separate lines**: Principal `P`, Rate `R`, and Time `T` (floats). Compute Simple Interest `SI = (P * R * T) / 100` and `Amount = P + SI`, then print them rounded to 2 decimal places on two lines (`SI: <val>` and `Amount: <val>`).',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Implement an IPO-verified algorithm in Python.',
        starterCode: `# Read Principal, Rate, Time (IPO: Input)
P = float(input())
R = float(input())
T = float(input())

# Process and Output
`,
        solutionCode: `P = float(input())
R = float(input())
T = float(input())

si = (P * R * T) / 100
amount = P + si

print(f"SI: {si:.2f}")
print(f"Amount: {amount:.2f}")`,
        testCases: [
          { input: '1000\n5\n2', expectedOutput: 'SI: 100.00\nAmount: 1100.00', isHidden: false },
          { input: '2500\n4.5\n4', expectedOutput: 'SI: 450.00\nAmount: 2950.00', isHidden: false },
          { input: '0\n10\n5', expectedOutput: 'SI: 0.00\nAmount: 0.00', isHidden: true }
        ],
        hints: ['Use `f"SI: {si:.2f}"` to format exactly 2 decimal places.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 2: INTRODUCTION TO PYTHON
  // =========================================================================
  {
    unitNumber: 2,
    title: 'Introduction to Python',
    expectedHours: 2.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Explore the history of Python, core language features, real-world applications, advantages and limitations, how the Python interpreter executes programs in Interactive vs Script mode, character set, indentation rules, and single-line vs multiline documentation comments.',
      content: `# Unit 2: Introduction to Python

## 1. History and Introduction
Python was conceived in the late 1980s and released in **February 1991** by **Guido van Rossum** at Centrum Wiskunde & Informatica (CWI) in the Netherlands. Named after the British comedy series *Monty Python's Flying Circus*, it emphasizes clean code readability with minimal boilerplate.

---

## 2. Key Features of Python
- **Simple & Readable:** Clean English-like syntax that minimizes punctuation clutter.
- **Interpreted:** Executed instruction-by-instruction without manual compilation steps.
- **Dynamically Typed:** Variable types are checked at runtime; no pre-declaration needed.
- **Platform Independent (Portable):** Same \`.py\` code runs across Windows, macOS, and Linux.
- **Free & Open-Source (FOSS):** Community-maintained with zero licensing cost.
- **High-Level & Cross-Paradigm:** Supports procedural, object-oriented, and functional styles plus "batteries included" standard libraries.

---

## 3. Applications of Python
| Domain | Real-World Examples |
|---|---|
| **AI, ML & Data Science** | NumPy, Pandas, Scikit-learn, PyTorch |
| **Web Development** | Django, Flask, FastAPI APIs |
| **Automation & Scripting** | DevOps task automation, web scraping, file batching |
| **Scientific Computing & GUIs** | SciPy, BioPython, Tkinter desktop utilities |

---

## 4. Advantages and Limitations
- **Advantages:** Rapid development speed, huge ecosystem, shallow learning curve, strong cross-platform support.
- **Limitations:** Slower raw execution speed than compiled C/C++, higher runtime memory consumption, less dominant in native mobile/browser execution, Global Interpreter Lock (GIL) limits CPU-bound multithreading in CPython.

---

## 5. Python Interpreter & Program Execution
The standard CPython **interpreter** executes code through two internal stages:
\`\`\`text
hello.py (Source) ---> [ Compiler ] ---> Bytecode (.pyc) ---> [ PVM (Python Virtual Machine) ] ---> Output
\`\`\`
1. **Translation:** Reads source lines, checks syntax/indentation, and compiles into platform-neutral **bytecode**.
2. **PVM Execution:** The **Python Virtual Machine (PVM)** interprets bytecode instructions line by line on the host CPU.

---

## 6. Interactive Mode vs Script Mode
| Feature | Interactive Mode (REPL) | Script Mode (\`.py\` File) |
|---|---|---|
| **Prompt** | \`>>>\` primary, \`...\` continuation | Plain text editor / IDE file |
| **Execution** | One statement at a time immediately | Entire file saved and run top-to-bottom |
| **Persistence** | Commands are lost on exit | Saved permanently on disk for reuse |
| **Best For** | Quick math tests, syntax experiments | Multi-line applications, assignments |

---

## 7. Writing Your First Python Program & Character Set
\`\`\`python
# First Python script
print("Hello, World!")
\`\`\`
### Python Character Set
Python 3 supports full Unicode for strings and uses:
- **Letters:** \`A-Z\`, \`a-z\`
- **Digits:** \`0-9\`
- **Special Symbols:** \`+ - * / ** \\ ( ) [ ] { } = ! = < > . , ; : ' " # @ & | ^ ~ _\`
- **Whitespaces:** Space, Tab, Newline (\`\\n\`), Carriage return

---

## 8. Python Indentation
Unlike C/C++/Java (which use curly braces \`{}\`), Python defines **code blocks strictly via leading whitespace (indentation)**.
- Convention: **4 spaces** per indentation level.
- Mixing tabs and spaces triggers \`TabError\`. Missing or misaligned spaces trigger \`IndentationError\`.

\`\`\`python
if 10 > 5:
    print("Inside the indented block")
print("Outside the block")
\`\`\`

---

## 9. Comments & Multiline Documentation
Comments make programs self-explanatory and are ignored during execution:
- **Single-line comment:** Begins with \`#\` and lasts until end of line.
- **Multiline block comments:** Multiple consecutive lines beginning with \`#\`.
- **Multiline Documentation Strings (Docstrings):** Enclosed in triple quotes \`"""..."""\` or \`'''...'''\` placed at the top of a module, function, or class—accessible at runtime via \`__doc__\`.

\`\`\`python
"""
Module: greeting.py
Purpose: Demonstrates single-line comments and documentation strings.
"""
# Print welcome banner
print("Python Ready")
\`\`\``,
      keyConcepts: [
        { title: 'Interactive vs Script Mode', explanation: 'Interactive REPL runs statements immediately at >>>; Script mode saves reusable .py files executed end-to-end.', codeExample: '>>> 2 + 3\n5\n# vs running python hello.py' },
        { title: 'Indentation Defines Blocks', explanation: 'Python requires consistent indentation (4 spaces) after colons; braces are for dictionaries/sets, not blocks.', codeExample: 'if True:\n    print("Valid indent")' },
        { title: 'Comments vs Docstrings', explanation: '# marks non-executed comments; triple-quoted strings at module/function tops act as runtime __doc__ metadata.', codeExample: '"""Greet user."""  # docstring\n# inline comment' }
      ],
      steps: [
        { num: 1, title: 'Open Interpreter / IDE', badge: 'Mode Choice', desc: 'Use >>> REPL for single tests or create a .py file for complete programs.', snippet: 'python3 my_first_program.py' },
        { num: 2, title: 'Document with Comments', badge: 'Readability', desc: 'Add a top docstring and crisp # comments explaining logic.', snippet: '"""Unit 2 Demo"""\n# Display greeting' },
        { num: 3, title: 'Respect 4-Space Blocks', badge: 'Structure', desc: 'Indent lines cleanly inside conditions, loops, and functions.', snippet: 'if ready:\n    print("Go!")' },
        { num: 4, title: 'Run via PVM', badge: 'Execution', desc: 'Interpreter compiles source to bytecode and PVM executes line by line.', snippet: 'Source -> Bytecode -> PVM -> stdout' }
      ],
      syntaxAnatomy: [
        { token: '# text', role: 'Single-line comment' },
        { token: '"""text"""', role: 'Multiline docstring' },
        { token: '>>>', role: 'Interactive REPL prompt' },
        { token: '.py', role: 'Python script extension' },
        { token: '4 spaces', role: 'Standard block indent' }
      ],
      conceptMindMap: {
        icon: '🐍',
        label: 'Introduction to Python',
        branches: [
          { title: '1. Origins & Traits', nodes: ['Guido van Rossum (1991)', 'Interpreted & Dynamically Typed', 'Portable FOSS Ecosystem'] },
          { title: '2. Execution Modes', nodes: ['Interactive Mode (>>> REPL)', 'Script Mode (.py files)', 'Bytecode + PVM Pipeline'] },
          { title: '3. Lexical Basics', nodes: ['Unicode Character Set', '4-Space Indentation Rule', 'No curly-brace blocks'] },
          { title: '4. Documentation', nodes: ['Single-line (#)', 'Multiline (# blocks)', 'Triple-quoted Docstrings'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Uneven indentation or assuming {} starts a block',
        wrongCode: 'x = 5\nif x > 0:\nprint("Positive")   # IndentationError!',
        whyFails: 'After a colon (:), Python requires the next statement to be indented by at least 1 consistent whitespace level.',
        rightTitle: 'Consistent 4-space block indentation',
        rightCode: 'x = 5\nif x > 0:\n    print("Positive")',
        whyWorks: 'Uniform 4-space indentation clearly associates statements with the enclosing block.'
      }],
      tips: [
        'Comments beginning with # are completely skipped by the compiler; triple quotes act as docstrings when at the start of a module/function/class.',
        'Interactive mode evaluates expressions directly (typing 3 + 4 outputs 7 without print), whereas Script mode requires print(3 + 4) to display output.',
        'Never mix tabs and spaces in the same file; always configure editors for 4 spaces per indent.'
      ],
      miniCheckpoints: [
        {
          id: 'u2_cp1',
          question: 'What happens if you write `5 * 6` without `print()` inside a `.py` file run in Script mode vs Interactive `>>>` mode?',
          options: ['Both print 30', 'Interactive mode prints 30; Script mode displays nothing', 'Script mode raises SyntaxError', 'Interactive mode ignores it'],
          correctOption: 1,
          explanation: 'The interactive REPL automatically echoes non-None expression results; scripts only print what print() outputs.'
        },
        {
          id: 'u2_cp2',
          question: 'Which error occurs when statements inside the same `if` block have inconsistent leading spaces?',
          options: ['ValueError', 'IndentationError', 'NameError', 'TypeError'],
          correctOption: 1,
          explanation: 'Python relies on leading whitespace for block structure and raises IndentationError when block levels mismatch.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Source to Bytecode', 'Interpreter compilation', '⚙️', 'The Python compiler parses .py text into compact bytecode instructions.', '# Source code\nprint("Hello")', 'Intermediate Form', 'Python Bytecode (.pyc)'),
        makeCardStage('Stage 2: PVM Execution', 'Line-by-line runtime', '▶️', 'The Python Virtual Machine translates bytecode into CPU operations.', '>>> 10 + 20\n30', 'REPL Mode Output', 'Auto-echoes expressions'),
        makeCardStage('Stage 3: Blocks & Docs', 'Whitespace & Documentation', '🧱', 'Blocks depend on 4-space indent; # and """ document intent cleanly.', '"""App Docstring"""\nif True:\n    print("OK")', 'Rule Enforced', 'No {} needed for blocks')
      ]
    }),
    exercises: [
      {
        title: 'Interactive vs Script Mode & Interpreter Pipeline',
        description: 'Assess understanding of how Python executes programs in interactive REPL vs script mode.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Distinguish interactive mode, script mode, and interpreter execution.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'A script file `calc.py` contains only two lines shown below and is executed via `python3 calc.py`. What output appears in the terminal?',
          codeSnippet: `# File: calc.py\n10 + 25\nprint("Done")`,
          options: [
            '35\nDone',
            'Done',
            'IndentationError',
            '10 + 25\nDone'
          ],
          correctOption: 1,
          explanation: 'In Script mode, bare expressions like `10 + 25` evaluate silently without printing unless wrapped in `print()`. Only `"Done"` is output.'
        },
        hints: ['Remember the difference between >>> interactive echo and saved .py scripts.'],
        xpReward: 15
      },
      {
        title: 'Debug Indentation & Comment Syntax Bugs',
        description: 'Spot the broken line causing `IndentationError` / `SyntaxError` in this introductory Python script and fix the code so it runs cleanly and prints the welcome lines.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Fix indentation and documentation comment syntax mistakes.',
        starterCode: `"""Display welcome banner"""
course = "Python"
if course == "Python":
print("Step 1: Character Set Ready")
    print("Step 2: Indentation Valid")`,
        solutionCode: `"""Display welcome banner"""
course = "Python"
if course == "Python":
    print("Step 1: Character Set Ready")
    print("Step 2: Indentation Valid")`,
        testCases: {
          buggyCode: `"""Display welcome banner"""
course = "Python"
if course == "Python":
print("Step 1: Character Set Ready")
    print("Step 2: Indentation Valid")`,
          errors: [{ line: 4, description: 'Missing 4-space indentation inside the if block after colon.' }],
          hint: 'Look at line 4 right below `if course == "Python":`.',
          solutionCode: `"""Display welcome banner"""
course = "Python"
if course == "Python":
    print("Step 1: Character Set Ready")
    print("Step 2: Indentation Valid")`,
          explanation: 'Line 4 lacked the mandatory 4-space indentation required after the `if ...:` header, causing an IndentationError.'
        },
        hints: ['Indent line 4 by 4 spaces to match line 5 inside the `if` block.'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: Python Features & Limitations',
        description: 'Analyze Python language characteristics regarding portability and execution speed.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Evaluate trade-offs between Python portability/readability and execution performance.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Python programs are typically slower in raw CPU execution speed than equivalent C programs.',
          reason: 'Python is interpreted via bytecode on the Python Virtual Machine (PVM) with dynamic type checking at runtime rather than compiled directly to native machine code.',
          correctOption: 0,
          explanation: 'Both A and R are true, and dynamic runtime interpretation on PVM explains why Python runs slower than ahead-of-time native C binaries.'
        },
        hints: ['Consider how bytecode interpretation & dynamic typing affect runtime overhead.'],
        xpReward: 20
      },
      {
        title: 'Write & Document Your First Python Program',
        description: 'Write a clean Python script that includes a module docstring (`"""..."""`) and a single-line comment (`# ...`), reads a learner\'s `name` via `input()`, and prints two lines:\n`Welcome, <name>!`\n`Python Script Ready.`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Author a documented Python script using comments, docstring, input(), and print().',
        starterCode: `"""
Unit 2 Lab: Structured First Python Script
"""
# Read name and print greeting
`,
        solutionCode: `"""
Unit 2 Lab: Structured First Python Script
"""
# Read name from standard input
name = input()
print(f"Welcome, {name}!")
print("Python Script Ready.")`,
        testCases: [
          { input: 'Aarav', expectedOutput: 'Welcome, Aarav!\nPython Script Ready.', isHidden: false },
          { input: 'Meera', expectedOutput: 'Welcome, Meera!\nPython Script Ready.', isHidden: false },
          { input: 'Kabir', expectedOutput: 'Welcome, Kabir!\nPython Script Ready.', isHidden: true }
        ],
        hints: ['Use `name = input()` and `print(f"Welcome, {name}!")`.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 3: PYTHON TOKENS
  // =========================================================================
  {
    unitNumber: 3,
    title: 'Python Tokens',
    expectedHours: 2.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master the five lexical building blocks (tokens) of Python: Keywords, Identifiers, Literals, Operators, and Punctuators—along with identifier naming rules, reserved words, dynamic variables, constant conventions, and L-values vs R-values.',
      content: `# Unit 3: Python Tokens

Every line of Python code is broken by the lexical analyzer into smallest meaningful units called **tokens** (lexical units). Python recognizes five categories of tokens:

1. **Keywords**
2. **Identifiers**
3. **Literals**
4. **Operators**
5. **Punctuators (Delimiters)**

---

## 1. Keywords & Reserved Words
**Keywords** are reserved words with predefined special meaning to the Python interpreter. You **cannot** use them as variable, function, or class names.
- All standard keywords except **\`True\`**, **\`False\`**, and **\`None\`** are entirely **lowercase**.
- Common keywords: \`if\`, \`elif\`, \`else\`, \`for\`, \`while\`, \`break\`, \`continue\`, \`def\`, \`return\`, \`class\`, \`import\`, \`from\`, \`as\`, \`and\`, \`or\`, \`not\`, \`is\`, \`in\`, \`pass\`.

Inspect all keywords anytime using:
\`\`\`python
import keyword
print(keyword.kwlist)
\`\`\`

---

## 2. Identifiers & Rules for Naming Identifiers
**Identifiers** are user-defined names for variables, functions, classes, and modules.

### Mandatory Rules:
1. First character **must** be a letter (\`A-Z\`, \`a-z\`) or underscore (\`_\`). Never a digit!
2. Remaining characters may contain letters, digits (\`0-9\`), or underscore (\`_\`).
3. **No spaces or special characters** (\`@\`, \`$\`, \`-\`, \`%\`, \`!\`).
4. **Cannot** be a reserved keyword (\`for = 5\` raises \`SyntaxError\`).
5. **Case-sensitive:** \`marks\`, \`Marks\`, and \`MARKS\` are three distinct identifiers.

| Candidate Name | Valid? | Reason |
|---|---|---|
| \`student_age\` | Valid | Letters and underscore |
| \`_temp2\` | Valid | Starts with underscore |
| \`2nd_score\` | Invalid | Starts with a digit |
| \`total-fee\` | Invalid | Hyphen is minus operator |
| \`global\` | Invalid | Reserved keyword |

---

## 3. Literals
**Literals** represent fixed raw data values embedded directly in source code:
- **String Literals:** Single-line (\`'abc'\`, \`"abc"\`) and multiline (\`'''...'''\`). Escape sequences: \`\\n\`, \`\\t\`, \`\\\\\`, \`\\'\`.
- **Numeric Literals:** Integers (\`42\`, \`0b101\`, \`0o17\`, \`0xFF\`), Floats (\`3.14\`, \`2.5e-3\`), Complex (\`4 + 5j\`).
- **Boolean Literals:** \`True\` and \`False\`.
- **Special Literal:** \`None\` (represents absence of a value / null reference).
- **Collection Literals:** Lists \`[1, 2]\`, Tuples \`(1, 2)\`, Dicts \`{'a': 1}\`, Sets \`{1, 2}\`.

---

## 4. Operators & Punctuators
- **Operators** perform computations or comparisons on operands: \`+ - * / // % ** == != < > <= >= and or not is in\`.
- **Punctuators (Delimiters)** organize structure and syntax: \`' " # \\ ( ) [ ] { } @ , : . = += ;\`.

---

## 5. Variables & Constants
- **Variables:** In Python, a variable is **not** a fixed-size memory box; it is a dynamic **label/reference** pointing to an object in memory. Reassigning \`x = "hello"\` points \`x\` to a new object (\`id(x)\` changes!).
- **Constants:** Python has no compiler-enforced \`const\` keyword, so developers follow the PEP 8 **\`ALL_CAPS\`** naming convention (e.g., \`PI = 3.14159\`, \`MAX_LIMIT = 100\`) to signal "do not modify".

---

## 6. L-values and R-values
In an assignment \`target = expression\`:
- **L-value (Left-hand value):** An assignable variable/target reference appearing on the **left** of \`=\` (must refer to a bindable name or mutable slot like \`x\` or \`lst[0]\`).
- **R-value (Right-hand value):** Any literal, variable, or computed expression whose **value** is evaluated on the **right** of \`=\`.

\`\`\`python
x = 10        # x is L-value, 10 is R-value
y = x + 5     # y is L-value, (x + 5) is R-value
# 10 = x      -> SyntaxError! Literal 10 cannot be an L-value
# a + b = 10  -> SyntaxError! Expression cannot be an L-value
\`\`\``,
      keyConcepts: [
        { title: '5 Python Token Categories', explanation: 'Every Python source file tokenizes into Keywords, Identifiers, Literals, Operators, or Punctuators.', codeExample: 'tax_rate = 0.18 + 0.0\n# identifier, punctuator(=), literal, op(+)' },
        { title: 'Identifier Naming Rules', explanation: 'Start with A-Z, a-z, or _. Continue with letters, digits, _. Case-sensitive, no hyphens/spaces, no keywords.', codeExample: '_score_1 = 98  # valid\n# 1score = 98  -> invalid' },
        { title: 'L-value vs R-value', explanation: 'L-value sits on the left of = (assignable target); R-value sits on the right (evaluatable expression).', codeExample: 'total = price * qty  # total=L-val, price*qty=R-val' }
      ],
      steps: [
        { num: 1, title: 'Tokenize Source Code', badge: 'Lexing', desc: 'Break each statement into Keywords, Identifiers, Literals, Operators, and Punctuators.', snippet: 'for idx in [1, 2]: -> kw, id, kw, punc, lit...' },
        { num: 2, title: 'Validate Identifier Names', badge: 'Rules', desc: 'Ensure no digit starts, no special chars like -, and no reserved keywords.', snippet: 'max_score = 100  # Upper/lower/underscore OK' },
        { num: 3, title: 'Bind References & Constants', badge: 'Variables', desc: 'Use snake_case for variables and UPPER_SNAKE_CASE for constants.', snippet: 'GST_RATE = 0.18\nfinal_amt = base * (1 + GST_RATE)' },
        { num: 4, title: 'Verify L-value = R-value', badge: 'Assignment', desc: 'Place bindable targets on LHS and value expressions on RHS.', snippet: 'a, b = b, a  # Valid multi L-value swap' }
      ],
      syntaxAnatomy: [
        { token: 'if / while', role: 'Reserved Keyword' },
        { token: 'user_count', role: 'Valid Identifier' },
        { token: '3.14 / None', role: 'Numeric / Special Literal' },
        { token: '+, //, is', role: 'Operator Token' },
        { token: ':, (), =', role: 'Punctuator / Delimiter' }
      ],
      conceptMindMap: {
        icon: '🧩',
        label: 'Python Tokens',
        branches: [
          { title: '1. Keywords & Names', nodes: ['Case-sensitive Reserved Words', 'True, False, None capitalized', 'Identifier Naming Rules'] },
          { title: '2. Literals', nodes: ['Int, Float, Complex', 'Single & Multiline Strings', 'Boolean & None Literals'] },
          { title: '3. Ops & Punctuators', nodes: ['Arithmetic/Logical Operators', 'Delimiters () [] {} : , =', 'Escape Characters \\n \\t'] },
          { title: '4. Bindings', nodes: ['Dynamic Object References', 'ALL_CAPS Constants Convention', 'L-value (LHS) vs R-value (RHS)'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Putting an expression or literal as an L-value, or using a keyword',
        wrongCode: 'class = "XI-A"    # SyntaxError: keyword!\nx + 1 = 10        # SyntaxError: non-assignable LHS',
        whyFails: '`class` is a reserved keyword, and `x + 1` is an R-value expression—it has no variable slot to bind.',
        rightTitle: 'Use descriptive valid identifiers on LHS only',
        rightCode: 'section_name = "XI-A"\nx = 10 - 1',
        whyWorks: 'Valid variable names serve as bindable L-values on the left of `=`.'
      }],
      tips: [
        'True, False, and None are the ONLY three keywords in Python starting with capital letters; true = 1 is actually a valid variable name (though poor style)!',
        'A single underscore `_` is a valid identifier often used as a throwaway variable in loops.',
        'Python constants are enforced by convention (`ALL_CAPS`), not syntax errors—always respect constant naming in shared codebases.'
      ],
      miniCheckpoints: [
        {
          id: 'u3_cp1',
          question: 'Which of the following is a VALID Python identifier?',
          options: ['1st_rank', 'gross-pay', '_totalMarks_1', 'return'],
          correctOption: 2,
          explanation: '`_totalMarks_1` starts with underscore and contains only letters, digits, and underscores. Digits cannot start names, `-` is subtraction, and `return` is a keyword.'
        },
        {
          id: 'u3_cp2',
          question: 'What is wrong with the statement `a + b = 25` in Python?',
          options: ['Nothing, it assigns both a and b', 'Left-hand side `a + b` is an R-value expression, not a valid L-value target', 'It needs parentheses `(a + b) = 25`', '25 cannot be on the right-hand side'],
          correctOption: 1,
          explanation: 'The left side of `=` must be a bindable L-value (variable/target), never a computed arithmetic expression.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Token Classification', 'Split statement into 5 token types', '🔍', 'Every keyword, identifier, literal, operator, and punctuator is categorized.', 'RATE = 10\namount = RATE * 5', '5 Categories', 'KW | ID | LIT | OP | PUNC'),
        makeCardStage('Stage 2: Identifier Check', 'Apply 4 lexical constraints', '✅', 'Validate first character, allowed symbols, case sensitivity, and keyword exclusion.', 'valid: _item2, Max\ninvalid: 2item, for', 'First Char Rule', 'Letter or _ only'),
        makeCardStage('Stage 3: L-value vs R-value', 'Target = Expression', '⚖️', 'Evaluate RHS completely first, then bind reference label on LHS.', 'L-value: total\nR-value: price + tax', 'Swap Idiom', 'a, b = b, a')
      ]
    }),
    exercises: [
      {
        title: 'Token & Identifier Rules Check',
        description: 'Determine which list contains **only** valid Python identifiers.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Distinguish valid Python identifiers from keywords and illegal token combinations.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'Which option contains ONLY valid Python identifiers?',
          codeSnippet: `# Note Python keyword casing: True, False, None`,
          options: [
            'True, _age, marks2',
            'true, _age, marks_2',
            'break, _val, num1',
            '2fast, tax$rate, none'
          ],
          correctOption: 1,
          explanation: '`True` and `break` are reserved keywords, `2fast` starts with a digit, and `tax$rate` uses `$`. Because Python is case-sensitive, lowercase `true`, `_age`, and `marks_2` are all valid identifiers!'
        },
        hints: ['Keywords are case-sensitive: `True` is a keyword, `true` is not.'],
        xpReward: 15
      },
      {
        title: 'Debug Invalid Tokens, Keywords & L-Value Mistakes',
        description: 'Identify and repair the invalid identifier and L-value/keyword errors in this token setup snippet so it runs without errors and prints the final tax total.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Repair keyword collisions, hyphenated identifiers, and invalid L-values.',
        starterCode: `BASE_PRICE = 500
tax-rate = 0.10
global = BASE_PRICE * tax-rate
500 + global = final_bill
print(final_bill)`,
        solutionCode: `BASE_PRICE = 500
tax_rate = 0.10
tax_amt = BASE_PRICE * tax_rate
final_bill = BASE_PRICE + tax_amt
print(final_bill)`,
        testCases: {
          buggyCode: `BASE_PRICE = 500
tax-rate = 0.10
global = BASE_PRICE * tax-rate
500 + global = final_bill
print(final_bill)`,
          errors: [
            { line: 2, description: 'Hyphen `-` is subtraction, not valid in identifier `tax-rate`.' },
            { line: 3, description: '`global` is a reserved Python keyword.' },
            { line: 4, description: '`500 + global` is an R-value expression and cannot be on the LHS of `=`.' }
          ],
          hint: 'Lines 2, 3, and 4 each violate a token/L-value rule.',
          solutionCode: `BASE_PRICE = 500
tax_rate = 0.10
tax_amt = BASE_PRICE * tax_rate
final_bill = BASE_PRICE + tax_amt
print(final_bill)`,
          explanation: 'Replace `tax-rate` with `tax_rate`, rename `global` to `tax_amt`, and put the variable `final_bill` on the L-value side.'
        },
        hints: ['Use underscores instead of hyphens, avoid `global`, and assign to `final_bill = ...`.'],
        xpReward: 25
      },
      {
        title: 'Token Classification & Constants Cloze',
        description: 'Fill in the missing Python tokens to check keywords programmatically and compute circle circumference using a standard constant.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Use keyword inspection, constant conventions, and valid punctuators.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `import keyword
PI_VAL = 3.14159
print(keyword.__BLANK_1__("while"))  # checks if "while" is reserved
radius = 10
circumference = __BLANK_2__ * PI_VAL * __BLANK_3__
print(circumference)`,
          blanks: [
            { id: 1, expected: ['iskeyword'], hint: 'Function in keyword module returning True/False' },
            { id: 2, expected: ['2'], hint: 'Multiplier in circumference formula 2 * pi * r' },
            { id: 3, expected: ['radius'], hint: 'Variable identifier defined on line 4' }
          ],
          explanation: 'Use `keyword.iskeyword("while")`, multiply by `2`, and reference the identifier `radius` defined above.'
        },
        hints: ['Use `iskeyword` from the `keyword` module.'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: L-values, R-values & Rebinding',
        description: 'Evaluate how Python variables work as dynamic references and L-value/R-value binding rules.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Understand L-value vs R-value semantics and dynamic binding.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'In Python, writing `a, b = b, a` cleanly swaps the values of `a` and `b` without overwriting `a` prematurely.',
          reason: 'Python completely evaluates the right-hand tuple R-value `(b, a)` before unpacking and binding values to the left-hand L-values `a` and `b`.',
          correctOption: 0,
          explanation: 'Both A and R are true: Python evaluates all R-values first into an anonymous tuple, then unpacks into the L-value names from left to right.'
        },
        hints: ['Think about execution order between RHS evaluation and LHS binding.'],
        xpReward: 20
      },
      {
        title: 'Variable Swapping & Constant Multiplier Lab',
        description: 'Define a constant `BONUS = 10`, read two integers `x` and `y` on separate lines, swap their values using Python tuple unpacking (`x, y = y, x`), add `BONUS` to the new `x`, and print `x` and `y` separated by a space.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Apply constant naming, L-value unpacking, and dynamic variable assignment.',
        starterCode: `BONUS = 10
x = int(input())
y = int(input())
# Swap x and y, add BONUS to new x, then print x, y
`,
        solutionCode: `BONUS = 10
x = int(input())
y = int(input())
x, y = y, x
x = x + BONUS
print(x, y)`,
        testCases: [
          { input: '5\n12', expectedOutput: '22 5', isHidden: false },
          { input: '100\n0', expectedOutput: '10 100', isHidden: false },
          { input: '-10\n25', expectedOutput: '35 -10', isHidden: true }
        ],
        hints: ['Swap first with `x, y = y, x`, then do `x = x + BONUS`.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 4: PYTHON DATA TYPES
  // =========================================================================
  {
    unitNumber: 4,
    title: 'Python Data Types',
    expectedHours: 3.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Explore Python built-in core data types (int, float, complex, bool, str, list, tuple, dict, NoneType), inspect objects using type(), distinguish mutable vs immutable objects in memory, and apply implicit and explicit type conversion.',
      content: `# Unit 4: Python Data Types

In Python, **every value is an object** with a runtime data type. Variables do not hold static types—the objects they point to do!

---

## 1. Core Built-In Data Types
| Category | Type | Description & Examples | Mutable? |
|---|---|---|---|
| **Numeric** | \`int\` | Whole numbers of unlimited size: \`42\`, \`-9\`, \`0b1010\` | Immutable |
| **Numeric** | \`float\` | Real numbers with decimal/exponent: \`3.14\`, \`1.5e2\` | Immutable |
| **Numeric** | \`complex\` | \`a + bj\` where \`.real\` & \`.imag\` are floats: \`3 + 4j\` | Immutable |
| **Boolean** | \`bool\` | Logical \`True\` (equals \`1\`) or \`False\` (equals \`0\`) | Immutable |
| **Sequence** | \`str\` | Ordered Unicode characters: \`"Python"\`, \`'A'\` | Immutable |
| **Sequence** | \`list\` | Ordered, changeable items in \`[ ]\`: \`[10, "hi", 3.5]\` | **Mutable** |
| **Sequence** | \`tuple\` | Ordered, unchangeable items in \`( )\`: \`(10, 20)\`, \`(5,)\` | Immutable |
| **Mapping** | \`dict\` | Key-value pairs in \`{ }\`: \`{"name": "Ananya", "age": 16}\` | **Mutable** |
| **Special** | \`NoneType\` | The single object \`None\` representing absence of value | Immutable |

> **Critical \`complex\` note:** Python uses **\`j\`** (not \`i\`) for the imaginary unit! Writing \`2 + 3i\` raises \`SyntaxError\`.

---

## 2. Inspecting Types with \`type()\`
Use \`type(obj)\` to check an object's exact class at runtime:
\`\`\`python
print(type(10))         # <class 'int'>
print(type(10.0))       # <class 'float'>
print(type(2 + 3j))     # <class 'complex'>
print(type(True))       # <class 'bool'>
print(type((5)))        # <class 'int'>  <-- Trap! Missing comma!
print(type((5,)))       # <class 'tuple'>
print(type(None))       # <class 'NoneType'>
\`\`\`

---

## 3. Mutable vs Immutable Data Types
- **Immutable Types (\`int\`, \`float\`, \`complex\`, \`bool\`, \`str\`, \`tuple\`, \`NoneType\`):** Once created in memory, their contents **cannot be changed in place**. Reassigning creates a **brand-new object** at a new memory address (\`id()\` changes).
- **Mutable Types (\`list\`, \`dict\`, \`set\`):** Can be modified **in place** without creating a new object (\`id()\` stays the exact same!).

\`\`\`python
# Immutable: new id created
s = "cat"
# s[0] = "b"   -> TypeError!
old_id = id(s)
s = "bat"      # points to a DIFFERENT str object (id changes)

# Mutable: same id preserved!
nums = [1, 2, 3]
list_id = id(nums)
nums[0] = 99   # modifies in place; id(nums) == list_id is True!
\`\`\`

---

## 4. Type Conversion (Implicit vs Explicit)
### A. Implicit Type Conversion (Automatic Promotion)
Python automatically converts smaller types to wider types to avoid data loss during expressions:
- \`int + float -> float\` (\`5 + 2.0 == 7.0\`)
- \`bool + int -> int\` (\`True + 4 == 5\`, \`False * 10 == 0\`)
- \`float + complex -> complex\`

### B. Explicit Type Conversion (Type Casting)
Manually converting values with constructor functions:
- \`int(x)\`: truncates floats toward zero (\`int(3.9) == 3\`, \`int(-3.9) == -3\`) or parses numeric integer strings (\`int("42") == 42\`). *Trap:* \`int("3.14")\` raises \`ValueError\`! Convert via \`int(float("3.14"))\`.
- \`float(x)\`: converts int/numeric string to float (\`float("7") == 7.0\`).
- \`str(x)\`: converts any object to string representation.
- \`bool(x)\`: \`False\` for **falsy** values (\`0\`, \`0.0\`, \`0j\`, \`None\`, \`""\`, \`[]\`, \`()\`, \`{}\`); \`True\` for everything else (including \`bool("False") == True\` because the string is non-empty!).
- \`complex(real, imag)\`: constructs complex numbers (\`complex(3, 4) -> (3+4j)\`).
- \`list(seq)\` / \`tuple(seq)\`: converts any iterable (\`str\`, \`range\`, \`tuple\`, \`list\`) into a list or tuple.`,
      keyConcepts: [
        { title: 'Mutable vs Immutable Memory Model', explanation: 'Mutable types (list, dict) change contents in place keeping the same id(); immutable types (int, float, str, tuple) require new objects on update.', codeExample: 'lst = [1, 2]\nlst.append(3)  # same id()\ns = "hi"\ns += "!"       # new id()' },
        { title: 'Implicit vs Explicit Conversion', explanation: 'Implicit conversion widens int+float automatically; explicit casting uses int(), float(), str(), bool(), complex().', codeExample: 'print(5 + 2.5)        # 7.5 (implicit)\nprint(int(3.9) + 1)   # 4 (explicit)' },
        { title: 'Truthiness & Falsy Values', explanation: '0, 0.0, None, "", [], (), {} evaluate to False in bool(); any non-empty string like "0" or "False" is True!', codeExample: 'print(bool(""), bool("False"))  # False True' }
      ],
      steps: [
        { num: 1, title: 'Inspect with type()', badge: 'Classification', desc: 'Verify numeric, boolean, sequence, mapping, and NoneType objects accurately.', snippet: 'type((7,)) -> tuple | type((7)) -> int' },
        { num: 2, title: 'Distinguish Mutability', badge: 'Memory', desc: 'Check whether an object allows in-place item assignment or raises TypeError.', snippet: 'lst[0] = 5  # OK | txt[0] = "A" -> TypeError' },
        { num: 3, title: 'Predict Implicit Promotion', badge: 'Coercion', desc: 'Expressions mixing bool/int/float/complex promote to the widest numeric type.', snippet: 'True + 3 + 2.5 -> 6.5 (float)' },
        { num: 4, title: 'Apply Safe Explicit Casts', badge: 'Casting', desc: 'Use float() before int() for decimal strings and guard non-numeric strings.', snippet: 'val = int(float("12.8"))  # 12' }
      ],
      syntaxAnatomy: [
        { token: '3 + 4j', role: 'Complex literal (j unit)' },
        { token: 'None', role: 'NoneType singleton literal' },
        { token: 'type(x)', role: 'Returns object runtime type' },
        { token: '[a, b]', role: 'Mutable list object' },
        { token: '(a,)', role: 'Immutable 1-item tuple' }
      ],
      conceptMindMap: {
        icon: '📦',
        label: 'Python Data Types',
        branches: [
          { title: '1. Numeric & Logic', nodes: ['int (arbitrary precision)', 'float & complex (a + bj)', 'bool (True=1, False=0) & None'] },
          { title: '2. Sequences & Maps', nodes: ['str (immutable chars)', 'list (mutable) & tuple (immutable)', 'dict ({key: value} mapping)'] },
          { title: '3. Mutability Rules', nodes: ['In-place edit keeps id()', 'Immutable raises TypeError on item assign', 'Rebinding changes object reference'] },
          { title: '4. Type Conversion', nodes: ['Implicit (int+float -> float)', 'Explicit: int(), float(), str()', 'bool("")=False vs bool("0")=True'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Parsing a decimal string directly with int() or forgetting tuple comma',
        wrongCode: 'n = int("3.9")    # ValueError!\nt = (5)           # int, NOT tuple!',
        whyFails: '`int("3.9")` fails because `.` is not a base-10 integer digit, and `(5)` is just grouping parentheses around integer `5`.',
        rightTitle: 'Chain float() first, and add trailing comma for 1-item tuple',
        rightCode: 'n = int(float("3.9"))  # 3\nt = (5,)               # <class \'tuple\'>',
        whyWorks: '`float("3.9")` parses the decimal cleanly before `int()` truncates to `3`, and `(5,)` creates a tuple.'
      }],
      tips: [
        'int(True) is 1 and int(False) is 0; bool is a subclass of int in Python.',
        'Calling int(float_val) truncates toward zero (e.g. int(-4.9) is -4), whereas math.floor(-4.9) is -5.',
        'Always remember: lists [ ] and dictionaries { } are mutable, while tuples ( ) and strings "" are immutable.'
      ],
      miniCheckpoints: [
        {
          id: 'u4_cp1',
          question: 'What does `print(type((10)), type((10,)), type(True + 2))` output?',
          options: ["<class 'tuple'> <class 'tuple'> <class 'bool'>", "<class 'int'> <class 'tuple'> <class 'int'>", "<class 'int'> <class 'int'> <class 'float'>", 'SyntaxError'],
          correctOption: 1,
          explanation: '(10) without a trailing comma is an int; (10,) is a tuple; True + 2 implicitly converts True to 1 and yields 3 (int).'
        },
        {
          id: 'u4_cp2',
          question: 'Which pair contains ONLY mutable data types?',
          options: ['str, tuple', 'int, list', 'list, dict', 'tuple, dict'],
          correctOption: 2,
          explanation: 'Lists and dictionaries support in-place modification; strings, tuples, numbers, booleans, and None are immutable.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Dynamic Type Tagging', 'Every object carries type & id', '🏷️', 'type() inspects the runtime class of any value or variable reference.', 'x = 3 + 4j\ntype(x)\nbool("0")', 'Output', "<class 'complex'> | True"),
        makeCardStage('Stage 2: Mutability in Memory', 'In-place vs New Object', '🧬', 'Mutating a list keeps its id(); changing a string allocates a new object.', 'a = [1, 2]; a[0] = 9  # same id\ns = "hi"; s += "!"    # new id', 'Key Difference', 'list/dict = Mutable'),
        makeCardStage('Stage 3: Implicit vs Explicit', 'Widening & Safe Casting', '🔄', 'Python promotes bool->int->float->complex implicitly; use constructors for strings.', '5 + True + 2.0  # implicit\nint(float("7.8")) # explicit', 'Results', '8.0 (float) & 7 (int)')
      ]
    }),
    exercises: [
      {
        title: 'Mutability & Single-Element Data Type Classification',
        description: 'Determine the runtime types and behaviors of Python literals and implicit conversions.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Identify outputs of type() on numeric, complex, tuple, None, and boolean expressions.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What will be printed by the following Python statements?',
          codeSnippet: `a = None\nb = (42)\nc = False + 3.5\nprint(type(a).__name__, type(b).__name__, type(c).__name__, bool("False"))`,
          options: [
            'NoneType tuple float False',
            'NoneType int float True',
            'None int int False',
            'TypeError'
          ],
          correctOption: 1,
          explanation: '`None` has type `NoneType`, `(42)` without comma is `int`, `False + 3.5` implicitly widens to `float`, and non-empty string `"False"` evaluates to `True` in `bool()`!'
        },
        hints: ['Check whether `(42)` has a trailing comma and whether `"False"` is an empty string.'],
        xpReward: 20
      },
      {
        title: 'Implicit & Explicit Type Conversion Cloze',
        description: 'Complete the missing explicit conversion calls so each string/number converts without raising `ValueError`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Safely chain explicit type conversions across strings, floats, ints, and complex numbers.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `raw_price = "49.75"
whole_price = int(__BLANK_1__(raw_price))
z = __BLANK_2__(3, 4)
flag = __BLANK_3__("")   # must evaluate to False
print(whole_price, z.real, flag)`,
          blanks: [
            { id: 1, expected: ['float'], hint: 'Parse decimal string to float before truncating to int' },
            { id: 2, expected: ['complex'], hint: 'Constructor for complex numbers from real and imaginary args' },
            { id: 3, expected: ['bool'], hint: 'Convert empty string to boolean False' }
          ],
          explanation: 'Convert "49.75" with float() before int(), construct 3+4j via complex(3, 4), and evaluate emptiness using bool("").'
        },
        hints: ['Remember `int("49.75")` fails unless parsed as `float` first.'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: Mutability of Strings & Tuples vs Lists',
        description: 'Reason about why lists modify in place while tuples and strings raise `TypeError`.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Connect object mutability in memory to Python item-assignment behavior.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Executing `nums = (10, 20); nums[0] = 99` raises a `TypeError` in Python.',
          reason: 'A `tuple` is an immutable sequence whose element references cannot be reassigned after creation.',
          correctOption: 0,
          explanation: 'Both A and R are true, and tuple immutability directly causes `TypeError` when trying to reassign `nums[0]`.'
        },
        hints: ['Can tuple slots be reassigned after the tuple is constructed?'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: Mutability & Implicit Conversion Types',
        description: 'Trace the value and runtime type name (`type(x).__name__`) after each statement (enter **3** rows).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace mutability vs rebinding and implicit type widening.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `x = 4 + True        # Line 1
y = x / 2           # Line 2
z = [1, 2]; z.append(3)  # Line 3`,
          tableHeaders: ['Step', 'Variable', 'Value', 'type().__name__'],
          expectedRows: [
            ['1', 'x', '5', 'int'],
            ['2', 'y', '2.5', 'float'],
            ['3', 'z', '[1, 2, 3]', 'list']
          ],
          explanation: '4 + True promotes True->1 giving 5 (int); `/` division always produces float (2.5); list.append mutates z in place to [1, 2, 3] (list).'
        },
        hints: ['Notice true division `/` always returns `float` even if divisible evenly.'],
        xpReward: 25
      },
      {
        title: 'Type Inspector & Explicit Conversion Lab',
        description: 'Read three lines from input:\n1. A decimal number string (e.g. `"12.75"`)\n2. An integer string (e.g. `"5"`)\n3. A real part integer `r` (imaginary part is fixed as `2`)\n\nCompute and print:\n- Line 1: `ImplicitSum: <float(line1) + int(line2)>` rounded to 2 decimals\n- Line 2: `TruncatedSum: <int(float(line1)) + int(line2)>`\n- Line 3: `Complex: <complex(r, 2)>` and its type name separated by `|` (`Complex: (3+2j) | complex`)',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Practice implicit widening, float->int explicit casting, complex(), and type().',
        starterCode: `dec_str = input()
int_str = input()
r = int(input())
# Perform implicit/explicit conversions and print 3 formatted lines
`,
        solutionCode: `dec_str = input()
int_str = input()
r = int(input())

f_val = float(dec_str)
i_val = int(int_str)
c_val = complex(r, 2)

print(f"ImplicitSum: {f_val + i_val:.2f}")
print(f"TruncatedSum: {int(f_val) + i_val}")
print(f"Complex: {c_val} | {type(c_val).__name__}")`,
        testCases: [
          { input: '12.75\n5\n3', expectedOutput: 'ImplicitSum: 17.75\nTruncatedSum: 17\nComplex: (3+2j) | complex', isHidden: false },
          { input: '9.99\n1\n0', expectedOutput: 'ImplicitSum: 10.99\nTruncatedSum: 10\nComplex: 2j | complex', isHidden: false },
          { input: '-4.8\n10\n-2', expectedOutput: 'ImplicitSum: 5.20\nTruncatedSum: 6\nComplex: (-2+2j) | complex', isHidden: true }
        ],
        hints: ['Notice `complex(0, 2)` prints as `2j` natively in Python f-strings (`{c_val}`), and `int(-4.8)` is `-4`.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 5: PYTHON OPERATORS
  // =========================================================================
  {
    unitNumber: 5,
    title: 'Python Operators',
    expectedHours: 3.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master every operator family in Python—Arithmetic, Relational, Logical, Assignment, Augmented Assignment, Identity (is, is not), and Membership (in, not in)—along with strict operator precedence, associativity rules, and step-by-step expression evaluation.',
      content: `# Unit 5: Python Operators

Operators perform arithmetic, logical, comparison, assignment, identity, and membership checks on values/variables (**operands**).

---

## 1. Arithmetic Operators
| Operator | Name | Example | Result | Key Note |
|---|---|---|---|---|
| \`+\` | Addition | \`7 + 3\` | \`10\` | Also concatenates str/list |
| \`-\` | Subtraction | \`7 - 3\` | \`4\` | Numeric difference |
| \`*\` | Multiplication | \`7 * 3\` | \`21\` | Also repeats sequences |
| \`/\` | True Division | \`8 / 2\` | \`4.0\` | **Always** returns \`float\`! |
| \`//\` | Floor Division | \`7 // 2\`, \`-7 // 2\` | \`3\`, \`-4\` | Rounds toward \`-infinity\` |
| \`%\` | Modulus (Remainder) | \`7 % 3\`, \`-7 % 3\` | \`1\`, \`2\` | Remainder matches divisor sign! |
| \`**\` | Exponentiation | \`2 ** 3\` | \`8\` | Right-to-left associative |

---

## 2. Relational (Comparison) Operators
Compare operands and return **\`bool\`** (\`True\` or \`False\`): \`==\`, \`!=\`, \`<\`, \`>\`, \`<=\`, \`>=\`.
Python uniquely supports **chained comparisons**:
\`\`\`python
x = 15
print(10 < x <= 20)   # Equivalent to: (10 < x) and (x <= 20) -> True
\`\`\`

---

## 3. Logical Operators & Short-Circuit Evaluation
Combine conditions using **\`and\`**, **\`or\`**, and **\`not\`**:
- **\`and\`:** Returns first **falsy** operand, else returns last operand. Stops early (**short-circuits**) if left side is falsy.
- **\`or\`:** Returns first **truthy** operand, else returns last operand. Stops early if left side is truthy.
- **\`not\`:** Always returns boolean \`True\` or \`False\`.

\`\`\`python
print(0 and 10 / 0)     # 0 (short-circuits cleanly; no ZeroDivisionError!)
print(5 or 10)          # 5
print(not 0)            # True
\`\`\`

---

## 4. Assignment & Augmented Assignment Operators
- Simple assignment: \`=\` binds RHS expression to LHS target.
- Augmented assignments modify and rebind: \`+=\`, \`-=\`, \`*=\`, \`/=\`, \`//=\`, \`%=\`, \`**=\`.
- *Important Trap:* \`x *= a + b\` evaluates RHS **completely first**: \`x = x * (a + b)\`, NOT \`x * a + b\`!

---

## 5. Identity Operators: \`is\`, \`is not\`
Check whether two references point to the **exact same object in memory** (\`id(a) == id(b)\`), unlike \`==\` which compares values:
\`\`\`python
a = [1, 2]
b = [1, 2]
c = a
print(a == b)     # True (equal contents)
print(a is b)     # False (two separate list objects!)
print(a is c)     # True (same object)
print(a is not b) # True
\`\`\`
*Rule:* Always use \`x is None\` / \`x is not None\` when checking for \`None\`.

---

## 6. Membership Operators: \`in\`, \`not in\`
Test whether an element or substring exists inside a sequence/collection (\`str\`, \`list\`, \`tuple\`, \`dict\` keys):
\`\`\`python
print("py" in "python")        # True
print(4 not in [1, 2, 3])      # True
# For dicts, 'in' checks KEYS, not values!
print("a" in {"a": 10})        # True
print(10 in {"a": 10})         # False
\`\`\`

---

## 7. Operator Precedence & Associativity (Expression Evaluation)
From **highest** precedence to **lowest** precedence:

| Priority | Operators | Associativity |
|---|---|---|
| 1 (Highest) | \`( )\` Parentheses | Inner to outer |
| 2 | \`**\` Exponentiation | **Right-to-Left** (\`2**3**2 == 2**(3**2) == 512\`) |
| 3 | \`+x\`, \`-x\` Unary plus/minus | Right-to-Left |
| 4 | \`*\`, \`/\`, \`//\`, \`%\` | **Left-to-Right** |
| 5 | \`+\`, \`-\` Binary add/subtract | Left-to-Right |
| 6 | \`<\`, \`<=\`, \`>\`, \`>=\`, \`!=\`, \`==\`, \`in\`, \`not in\`, \`is\`, \`is not\` | Left-to-Right (chained) |
| 7 | \`not\` Logical NOT | Right-to-Left |
| 8 | \`and\` Logical AND | Left-to-Right |
| 9 (Lowest) | \`or\` Logical OR | Left-to-Right |

### Step-by-Step Evaluation Walkthrough:
Evaluate: \`3 + 4 * 2 ** 2 // 5 - 1\`
1. \`2 ** 2\` -> \`4\`  => \`3 + 4 * 4 // 5 - 1\`
2. \`4 * 4\` -> \`16\`  => \`3 + 16 // 5 - 1\` (Left-to-Right for \`*\` and \`//\`)
3. \`16 // 5\` -> \`3\` => \`3 + 3 - 1\`
4. \`3 + 3\` -> \`6\`   => \`6 - 1 = 5\``,
      keyConcepts: [
        { title: 'Precedence & Right-Associative **', explanation: 'Parentheses first, then ** (Right-to-Left!), unary +/-, * / // % (Left-to-Right), + -, comparisons, not, and, or.', codeExample: '2 ** 3 ** 2   # 2 ** 9 = 512, NOT 8 ** 2 = 64' },
        { title: 'is vs == Identity Check', explanation: '== checks equal value; `is` checks identical memory address id(). Use `is None` for None checks.', codeExample: 'a = [1]; b = [1]\nprint(a == b, a is b)  # True False' },
        { title: 'Membership & Dict Keys', explanation: '`in` searches characters in strings, items in lists/tuples, and strictly KEYS in dictionaries.', codeExample: 'print("ok" in "book")  # True\nprint(5 in {5: "five"}) # True (key check)' }
      ],
      steps: [
        { num: 1, title: 'Resolve Brackets & Power (**)', badge: 'Tier 1-2', desc: 'Evaluate innermost parentheses and right-associative exponentiation first.', snippet: '2 ** 1 ** 4 -> 2 ** (1**4) = 2' },
        { num: 2, title: 'Multiplicative Left-to-Right', badge: 'Tier 4', desc: 'Evaluate *, /, //, % strictly left to right at equal precedence.', snippet: '10 // 3 * 2 -> (10 // 3) * 2 = 6' },
        { num: 3, title: 'Additive & Relational Checks', badge: 'Tier 5-6', desc: 'Compute +/- before comparisons, membership (`in`), and identity (`is`).', snippet: '3 + 2 in [4, 5] -> 5 in [4, 5] -> True' },
        { num: 4, title: 'Logical: not -> and -> or', badge: 'Tier 7-9', desc: 'Apply not, then short-circuiting and, then short-circuiting or.', snippet: 'True or False and False -> True' }
      ],
      syntaxAnatomy: [
        { token: 'a // b', role: 'Floor division (toward -inf)' },
        { token: '2 ** 3 ** 2', role: 'Right-associative power (512)' },
        { token: 'x *= a + b', role: 'Equals x = x * (a + b)' },
        { token: 'x is y', role: 'Checks id(x) == id(y)' },
        { token: 'k in seq', role: 'Membership check' }
      ],
      conceptMindMap: {
        icon: '⚡',
        label: 'Python Operators',
        branches: [
          { title: '1. Arithmetic & Assign', nodes: ['+ - * / // % **', 'Augmented: += -= *= //= %=', 'RHS evaluates fully before op='] },
          { title: '2. Compare & Logic', nodes: ['Relational chains: 1<x<5', 'Short-circuit: not > and > or', 'Returns truthy/falsy values'] },
          { title: '3. Identity & Member', nodes: ['is / is not (Memory id)', '== compares value only', 'in / not in (sequences/dict keys)'] },
          { title: '4. Order of Eval', nodes: ['PEMDAS + Left-to-Right rule', '** is Right-to-Left', '-7 // 2 == -4 (floor)'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Confusing `is` with `==` or treating `x *= a + b` as `x * a + b`',
        wrongCode: 'x = 2\nx *= 3 + 4   # Student expects 2*3 + 4 = 10!\n# Also: if s is "hello":  # unreliable!',
        whyFails: 'Augmented assignment wraps the entire RHS (`2 * (3 + 4) = 14`), and `is` checks object identity rather than string value equality.',
        rightTitle: 'Evaluate full RHS in augmented assignment & use == for values',
        rightCode: 'x = 2\nx *= (3 + 4)  # 14\nif s == "hello": print("Match")',
        whyWorks: 'Respects RHS evaluation rules and reliably tests value equality.'
      }],
      tips: [
        'Because `and` has higher precedence than `or`, `True or False and False` evaluates `False and False` first -> `True or False` -> `True`.',
        'On negative floor division, remember Python rounds DOWN toward negative infinity: `-11 // 3 == -4`, and `(-11) % 3 == 1` so `(-4)*3 + 1 == -11`.',
        'Never use `is` to compare user-entered integers or strings—always use `==`; reserve `is` for `None` or explicit alias checks.'
      ],
      miniCheckpoints: [
        {
          id: 'u5_cp1',
          question: 'What is the result of `10 - 2 ** 3 // 2 * 3`?',
          options: ['12', '-2', '4', '1'],
          correctOption: 1,
          explanation: '2**3 = 8; then 8 // 2 = 4; then 4 * 3 = 12 (Left-to-Right!); finally 10 - 12 = -2.'
        },
        {
          id: 'u5_cp2',
          question: 'Given `a = [1, 2]` and `b = [1, 2]`, what do `a == b` and `a is b` return respectively?',
          options: ['True, True', 'True, False', 'False, True', 'False, False'],
          correctOption: 1,
          explanation: 'Two distinct list literals occupy different memory objects: their values are equal (`==` True) but their identities differ (`is` False).'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Precedence Tree', '** Right-to-Left, *,//,% Left-to-Right', '🧮', 'Higher-precedence operators bind tighter before addition/subtraction runs.', '2 ** 3 ** 2\n15 // 4 * 2', 'Results', '512  &  6'),
        makeCardStage('Stage 2: Short-Circuit Logic', 'not > and > or', '🚦', 'and/or stop evaluating as soon as outcome is decided and return the deciding operand.', '0 and (5 / 0)\n"hi" or "bye"', 'Short-Circuit Values', '0  &  "hi"'),
        makeCardStage('Stage 3: Identity vs Membership', 'is vs == and in', '🔑', 'Compare memory identity with `is`, value with `==`, and presence with `in`.', 'x = [1, 2]; y = x[:]\nx == y, x is y, 2 in x', 'Booleans', 'True, False, True')
      ]
    }),
    exercises: [
      {
        title: 'Precedence, Associativity & Logical Short-Circuiting',
        description: 'Evaluate a compound Python expression combining exponentiation associativity, floor division, and logical operator precedence.',
        difficulty: 'intermediate',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Evaluate expressions accurately using operator precedence and associativity rules.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What is printed by the Python code below?',
          codeSnippet: `p = 2 ** 3 ** 2\nq = -7 // 2\nr = True or False and False\nprint(p, q, r)`,
          options: [
            '64 -3 False',
            '512 -4 True',
            '512 -3 True',
            '64 -4 False'
          ],
          correctOption: 1,
          explanation: '`2 ** (3 ** 2) = 512` (right-associative); `-7 // 2 = -4` (floors toward -inf); `and` runs before `or` so `True or (False and False) = True`.'
        },
        hints: ['Remember `**` groups right-to-left and `//` floors downward even for negatives.'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: Augmented Assignment & Operators',
        description: 'Trace `x` and `y` at the end of each line (**3** rows total). Remember RHS of augmented assignment evaluates completely before applying the operator.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace augmented assignments and mixed arithmetic operators.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `x = 10; y = 3
x %= y          # Step 1
y *= x + 4      # Step 2 (Watch precedence!)
x += y ** 2     # Step 3`,
          tableHeaders: ['Step', 'x', 'y'],
          expectedRows: [
            ['1', '1', '3'],
            ['2', '1', '15'],
            ['3', '226', '15']
          ],
          explanation: 'Step 1: x = 10 % 3 = 1. Step 2: y = 3 * (1 + 4) = 15. Step 3: x = 1 + 15**2 = 1 + 225 = 226.'
        },
        hints: ['In Step 2, `y *= x + 4` means `y = y * (x + 4)`, NOT `(y * x) + 4`.'],
        xpReward: 25
      },
      {
        title: 'Assertion-Reason: Identity (`is`) vs Value Equality (`==`)',
        description: 'Analyze object identity vs equality comparison across mutable sequences.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Differentiate `is` / `is not` from `==` / `!=`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'After executing `L1 = [5, 6]; L2 = L1; L3 = [5, 6]`, `L1 is L2` evaluates to `True` while `L1 is L3` evaluates to `False`.',
          reason: 'The `is` operator checks whether two variables reference the exact same memory object (`id()`), whereas `L3` creates a separate list object with equal values.',
          correctOption: 0,
          explanation: 'Both A and R are true, and R correctly explains why aliasing `L2 = L1` passes `is` while a new literal `[5, 6]` fails `is`.'
        },
        hints: ['Check whether `L1` and `L3` share the same `id()` in memory.'],
        xpReward: 20
      },
      {
        title: 'Complete Membership & Identity Expression Cloze',
        description: 'Fill the blanks using identity and membership operators to validate tokens safely.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Use `is not`, `in`, and `not in` idiomatically.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `allowed = ["read", "write"]
role = "guest"
token = "abc"
ok_token = token __BLANK_1__ None
can_edit = "write" __BLANK_2__ allowed and role __BLANK_3__ ["banned", "blocked"]
print(ok_token, can_edit)`,
          blanks: [
            { id: 1, expected: ['is not'], hint: 'Identity check verifying token is not None' },
            { id: 2, expected: ['in'], hint: 'Membership operator testing presence in allowed' },
            { id: 3, expected: ['not in'], hint: 'Membership operator ensuring role is excluded' }
          ],
          explanation: 'Idiomatic Python uses `is not None`, `in allowed`, and `not in [...]`.'
        },
        hints: ['Use `is not` for None checks and `in` / `not in` for collections.'],
        xpReward: 20
      },
      {
        title: 'Expression & Operator Toolkit: Quotient, Remainder, Power & Membership',
        description: 'Read two integers `a` and `b` (`b != 0`) and a character `ch` (on 3 input lines). Print:\n- Line 1: `FloorDiv: <a // b> | Mod: <a % b> | Power: <b ** 2>`\n- Line 2: `InRange: <True if 1 <= a <= 100 else False> | VowelCheck: <True if ch in "aeiouAEIOU" else False>`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine arithmetic, chained relational, and membership operators in Python.',
        starterCode: `a = int(input())
b = int(input())
ch = input().strip()
# Compute and print the 2 summary lines
`,
        solutionCode: `a = int(input())
b = int(input())
ch = input().strip()

print(f"FloorDiv: {a // b} | Mod: {a % b} | Power: {b ** 2}")
print(f"InRange: {1 <= a <= 100} | VowelCheck: {ch in 'aeiouAEIOU'}")`,
        testCases: [
          { input: '17\n5\ne', expectedOutput: 'FloorDiv: 3 | Mod: 2 | Power: 25\nInRange: True | VowelCheck: True', isHidden: false },
          { input: '-7\n2\nz', expectedOutput: 'FloorDiv: -4 | Mod: 1 | Power: 4\nInRange: False | VowelCheck: False', isHidden: false },
          { input: '100\n10\nA', expectedOutput: 'FloorDiv: 10 | Mod: 0 | Power: 100\nInRange: True | VowelCheck: True', isHidden: true }
        ],
        hints: ['Python chained comparison `1 <= a <= 100` evaluates directly to `True` or `False`.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 6: INPUT AND OUTPUT
  // =========================================================================
  {
    unitNumber: 6,
    title: 'Input and Output',
    expectedHours: 2.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master console I/O in Python: how input() works, custom formatting with print() using sep and end parameters, explicit type casting of inputs, output formatting with f-strings, expression evaluation, handling multiple inputs cleanly, and preventing common I/O errors.',
      content: `# Unit 6: Input and Output

Interactive programs receive data via **\`input()\`** and present results via **\`print()\`**.

---

## 1. The \`input()\` Function & Type Casting
- \`input([prompt])\` pauses execution, waits for the user to press Enter, and **ALWAYS returns a string (\`str\`)**—even if the user types digits!
- To perform math, cast explicitly right away:
\`\`\`python
age = int(input("Enter age: "))
price = float(input("Enter price: "))
\`\`\`
*Trap:* Writing \`x = input() + 1\` when the user enters \`5\` fails with \`TypeError: can only concatenate str (not "int") to str\`.

---

## 2. \`print()\`, \`sep\`, and \`end\` Parameters
Syntax: \`print(*objects, sep=' ', end='\\n')\`

| Parameter | Default | Role | Example & Output |
|---|---|---|---|
| **\`sep\`** | \`' '\` (single space) | Text inserted **between** multiple comma arguments | \`print(12, 8, 2026, sep='-')\` -> \`12-8-2026\` |
| **\`end\`** | \`'\\n'\` (newline) | Text printed **after** the last argument | \`print("A", end=' '); print("B")\` -> \`A B\` |

---

## 3. Formatting Output & Evaluating Expressions
- **f-Strings (Recommended):** Fast, readable inline expression evaluation & precision control:
\`\`\`python
qty, price = 3, 19.5
print(f"Total for {qty} items = {qty * price:.2f}")  # Total for 3 items = 58.50
\`\`\`
- **\`eval()\` Caution:** \`eval(expr_str)\` parses and executes arbitrary Python expressions (\`eval("2 + 3 * 4") == 14\`). Great for simple controlled calculator demos, **unsafe** on untrusted user input!
- **Printing Expressions Directly:** \`print("Sum =", a + b, "Product =", a * b)\` evaluates each expression before output.

---

## 4. Reading Multiple Inputs
- **Separate lines:**
\`\`\`python
a = int(input())
b = int(input())
\`\`\`
- **Single line (space-separated):** Use \`.split()\` + unpacking / \`map()\`:
\`\`\`python
x, y = map(int, input().split())
words = input().split()   # returns list of strings
\`\`\`

---

## 5. Common Input/Output Errors
| Error Type | Example Cause | Fix |
|---|---|---|
| **\`TypeError\`** | \`n = input(); print(n + 5)\` | Cast \`int(input())\` before \`+\` |
| **\`ValueError\`** | \`int("hello")\` or \`int("4.5")\` | Enter valid digits or use \`int(float(...))\` |
| **\`ValueError: not enough values to unpack\`** | User enters 1 value for \`a, b = input().split()\` | Provide matching delimiter/values |`,
      keyConcepts: [
        { title: 'input() Always Returns str', explanation: 'Cast input() with int() or float() for arithmetic; otherwise + performs string concatenation ("2" + "3" == "23").', codeExample: 'a = int(input())\nb = int(input())\nprint(a + b)' },
        { title: 'sep vs end in print()', explanation: 'sep separates arguments inside ONE print() call; end replaces the trailing newline between consecutive print() calls.', codeExample: 'print(1, 2, sep="-", end="!")\nprint(3)   # prints 1-2!3' },
        { title: 'Multiple Inputs with split()', explanation: 'map(int, input().split()) splits whitespace-delimited tokens on one line into integers.', codeExample: 'x, y, z = map(int, input().split())' }
      ],
      steps: [
        { num: 1, title: 'Read & Cast Inputs', badge: 'Input', desc: 'Wrap input() with int() or float(), or use map(int, input().split()) for multi-value lines.', snippet: 'a, b = map(int, input().split())' },
        { num: 2, title: 'Evaluate Expressions Safely', badge: 'Process', desc: 'Compute expressions cleanly in variables or inside print/f-strings.', snippet: 'total = a * b' },
        { num: 3, title: 'Control Layout with sep & end', badge: 'Output', desc: 'Use sep for delimiters between args and end to keep output on the same line.', snippet: 'print(d, m, y, sep="/", end=" ")' },
        { num: 4, title: 'Avoid ValueError & TypeError', badge: 'Safety', desc: 'Ensure decimal strings cast to float() first and numeric outputs stringify inside +.', snippet: 'print(f"Score: {score:.1f}")' }
      ],
      syntaxAnatomy: [
        { token: 'input()', role: 'Reads 1 line as str' },
        { token: 'sep="-"', role: 'Between print arguments' },
        { token: 'end=" "', role: 'Instead of trailing \\n' },
        { token: '{x:.2f}', role: '2-decimal f-string format' },
        { token: 'map(int, input().split())', role: 'Reads space-separated ints' }
      ],
      conceptMindMap: {
        icon: '💬',
        label: 'Input & Output',
        branches: [
          { title: '1. Reading Input', nodes: ['input() returns str always', 'Explicit int()/float() cast', 'input().split() & map()'] },
          { title: '2. print() Controls', nodes: ['sep defaults to space', 'end defaults to \\n', 'Comma vs + concatenation'] },
          { title: '3. Formatting & Eval', nodes: ['f-strings & :.2f precision', 'Expression eval in print()', 'eval() security awareness'] },
          { title: '4. Common I/O Bugs', nodes: ['TypeError: str + int', 'ValueError: invalid int literal', 'Unpack count mismatch'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Expecting sep to join separate print() calls or forgetting input() returns str',
        wrongCode: 'x = input()   # user types 10\ny = input()   # user types 20\nprint(x + y)  # Prints 1020 instead of 30!',
        whyFails: 'Without `int()`, `x` and `y` remain strings, so `+` joins text (`"1020"`).',
        rightTitle: 'Cast inputs cleanly and configure sep/end properly',
        rightCode: 'x = int(input())\ny = int(input())\nprint(x, y, sep="+", end="=")\nprint(x + y)  # Prints 10+20=30',
        whyWorks: 'Integer casting performs arithmetic addition, while `sep` and `end` shape multi-part formatting.'
      }],
      tips: [
        'If a print() statement has ONLY ONE argument (e.g., print("Hi", sep="-")), `sep` has nothing to separate and has no visible effect!',
        'Watch `end=""` on consecutive prints: the next print() starts immediately with zero space unless you add one.',
        'Avoid calling `int(input())` when test input might contain decimals—prefer `float(input())` if fractional inputs are possible.'
      ],
      miniCheckpoints: [
        {
          id: 'u6_cp1',
          question: 'What does the following snippet print?\n`print("Py", "thon", sep="", end="@")` followed by `print("3.12")`',
          options: ['Py thon@\n3.12', 'Python@3.12', 'Py-thon@3.12', 'Python\n@3.12'],
          correctOption: 1,
          explanation: '`sep=""` joins "Py" and "thon" with nothing between them -> "Python", and `end="@"` appends "@" without a newline so "3.12" stays on the same line.'
        },
        {
          id: 'u6_cp2',
          question: 'Why does `int(input())` raise `ValueError` when the user types `12.5`?',
          options: ['input() returned a float instead of string', 'The decimal point `.` is invalid inside base-10 int string parsing', 'print() is missing', 'IndentationError occurred'],
          correctOption: 1,
          explanation: '`int("12.5")` fails because Python `int()` only parses integer digits and sign from strings; use `float()` first.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: input() Returns str', 'Always convert before math', '⌨️', 'Digits typed by user arrive as characters until explicitly cast.', 'a = input()      # "12"\nint(a) + 3       # 15', 'Result', '"12"+"3"="123" vs 15'),
        makeCardStage('Stage 2: sep & end Mechanics', 'Shape multi-argument output', '🖨️', 'sep acts inside print(); end determines how the line finishes.', 'print(1, 2, sep=":", end=" -> ")\nprint(3)', 'Output Line', '1:2 -> 3'),
        makeCardStage('Stage 3: Multi-Input & Format', 'Split & round precision', '✨', 'Use .split() for single-line values and f-strings for decimals.', 'a, b = map(int, input().split())\nprint(f"{a/b:.2f}")', 'Formatted Float', 'Exact 2-decimal text')
      ]
    }),
    exercises: [
      {
        title: 'Output Prediction: `sep` and `end` Parameters',
        description: 'Trace the exact single-line or multi-line console output produced by custom `sep` and `end` arguments.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Predict console formatting with print(..., sep=..., end=...).',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What exact output does this code produce?',
          codeSnippet: `print(10, 20, 30, sep="-", end=" | ")\nprint("OK", sep="*", end="!")\nprint("Done")`,
          options: [
            '10-20-30 | OK*!Done',
            '10-20-30\nOK!Done',
            '10-20-30 | OK!Done',
            '10 20 30 | OK!Done'
          ],
          correctOption: 2,
          explanation: 'Line 1 prints `10-20-30 | ` (no newline). Line 2 has only 1 positional arg `"OK"`, so `sep="*"` has nothing to separate, printing `OK!`. Line 3 appends `Done` right after `!`.'
        },
        hints: ['Remember `sep` only inserts between 2 or more positional arguments in the SAME `print()`.'],
        xpReward: 20
      },
      {
        title: 'Debug Common `input()` Type Casting & Concatenation Errors',
        description: 'Fix the `TypeError` and string-vs-int concatenation mistakes in this pricing calculator.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Prevent common I/O TypeError bugs when mixing strings and numbers.',
        starterCode: `qty_str = "4"
price_str = "25.5"
total = qty_str * price_str
print("Bill: " + total)`,
        solutionCode: `qty = int("4")
price = float("25.5")
total = qty * price
print("Bill: " + str(total))`,
        testCases: {
          buggyCode: `qty_str = "4"
price_str = "25.5"
total = qty_str * price_str
print("Bill: " + total)`,
          errors: [
            { line: 3, description: 'Cannot multiply two strings (`str * str` raises TypeError).' },
            { line: 4, description: 'Cannot concatenate `str` + numeric `total` directly with `+`.' }
          ],
          hint: 'Convert `qty_str` to `int`, `price_str` to `float`, and stringify or use f-string in `print`.',
          solutionCode: `qty = int("4")
price = float("25.5")
total = qty * price
print("Bill: " + str(total))`,
          explanation: 'Strings cannot be multiplied together, and `+` requires matching string types unless commas or f-strings are used.'
        },
        hints: ['Convert numeric strings with `int()` / `float()` and use `str(total)` or `f"Bill: {total}"`.'],
        xpReward: 20
      },
      {
        title: 'Multi-Input & Precision Formatting Cloze',
        description: 'Complete the missing fragments to read two space-separated integers, print them separated by `/`, and display their average to 2 decimal places.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Parse multi-value lines and apply f-string precision formatting.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `a, b = __BLANK_1__(int, input().split())
print(a, b, __BLANK_2__="/")
avg = (a + b) / 2
print(f"Average: {avg:__BLANK_3__}")`,
          blanks: [
            { id: 1, expected: ['map'], hint: 'Applies int conversion across split input tokens' },
            { id: 2, expected: ['sep'], hint: 'print() parameter controlling separator between a and b' },
            { id: 3, expected: ['.2f'], hint: 'Format specifier for 2 fixed decimal places' }
          ],
          explanation: '`map(int, input().split())` converts each token, `sep="/"` inserts slash between arguments, and `:.2f` rounds output cleanly.'
        },
        hints: ['Blank 3 goes after the colon inside `{avg:...}`.'],
        xpReward: 20
      },
      {
        title: 'Formatted Date, Receipt & Multiple-Input Calculator',
        description: 'Read two lines:\n1. Three space-separated strings: `day month year` (e.g., `15 08 2026`)\n2. An item name, integer quantity, and float unit price separated by spaces (e.g., `Notebook 3 45.5`)\n\nPrint:\n- Line 1: Date formatted using `sep="-"` -> e.g. `15-08-2026`\n- Line 2: `<item>: Total = <total formatted to 2 decimals>`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Handle multiple single-line inputs and custom print formatting.',
        starterCode: `d, m, y = input().split()
item, qty_s, price_s = input().split()
# Print formatted date and item bill total
`,
        solutionCode: `d, m, y = input().split()
item, qty_s, price_s = input().split()
qty = int(qty_s)
price = float(price_s)
print(d, m, y, sep="-")
print(f"{item}: Total = {qty * price:.2f}")`,
        testCases: [
          { input: '15 08 2026\nNotebook 3 45.5', expectedOutput: '15-08-2026\nNotebook: Total = 136.50', isHidden: false },
          { input: '01 01 2027\nPen 10 12', expectedOutput: '01-01-2027\nPen: Total = 120.00', isHidden: false },
          { input: '29 02 2024\nMarker 0 50.25', expectedOutput: '29-02-2024\nMarker: Total = 0.00', isHidden: true }
        ],
        hints: ['Split each input line into variables, cast `qty` and `price`, and format with `:.2f`.'],
        xpReward: 25
      }
    ]
  },

  // =========================================================================
  // UNIT 7: PYTHON ERRORS AND DEBUGGING
  // =========================================================================
  {
    unitNumber: 7,
    title: 'Python Errors and Debugging',
    expectedHours: 2.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Learn to diagnose, classify, and systematically fix Python errors—SyntaxError, IndentationError, Runtime exceptions (ZeroDivisionError, TypeError, ValueError, NameError, IndexError, KeyError), and hidden Logical errors—by reading tracebacks effectively and applying structured testing and debugging techniques.',
      content: `# Unit 7: Python Errors and Debugging

Every programmer encounters errors (**bugs**). Knowing how to classify an error instantly slashes debugging time.

---

## 1. The Four Primary Error Categories

### 1. Syntax Errors (\`SyntaxError\`)
Occur **before execution starts** when code breaks Python grammar rules:
- Missing colon \`:\` after \`if\`, \`elif\`, \`else\`, \`for\`, \`while\`, \`def\`
- Unclosed parentheses \`(\` or quotes \`"\`
- Using \`=\` (assignment) inside a condition \`if x = 5:\` instead of \`==\`
- Using a keyword as a variable name (\`for = 1\`)

### 2. Indentation Errors (\`IndentationError\` / \`TabError\`)
A specialized compile-time syntax error triggered by faulty leading whitespace:
- Forgetting to indent after a colon \`:\`
- Unexpected extra indent on a sequential statement
- Unindent not matching any outer indentation level
- Mixing tabs and spaces (\`TabError\`)

### 3. Runtime Errors (Exceptions)
Grammar is valid, so the program starts running—but crashes mid-execution on an illegal operation:
| Exception Name | Common Cause |
|---|---|
| \`ZeroDivisionError\` | Dividing or modulo by zero (\`10 / 0\`, \`5 % 0\`) |
| \`NameError\` | Using an undefined/misspelled variable before assignment |
| \`TypeError\` | Incompatible operand types (\`"age: " + 16\`, \`len(123)\`) |
| \`ValueError\` | Correct type, invalid content (\`int("abc")\`, \`math.sqrt(-1)\`) |
| \`IndexError\` | Accessing sequence index out of bounds (\`[1, 2][5]\`) |
| \`KeyError\` | Accessing missing dictionary key directly (\`d["missing"]\`) |

### 4. Logical Errors (The Hardest Bugs!)
The program has valid syntax and **does not crash**, so Python prints an output—but the output is **mathematically or logically wrong**!
- Missing parentheses in averages: \`avg = a + b + c / 3\`
- Off-by-one loop bounds: \`range(1, n)\` instead of \`range(1, n + 1)\`
- Using \`>\` instead of \`<\`, or resetting accumulators inside the loop body

---

## 2. How to Read a Python Traceback
Python tracebacks print call history from **top (caller)** to **bottom (failure point)**. **Always read from the bottom up:**

\`\`\`text
Traceback (most recent call last):
  File "marks.py", line 4, in <module>
    pct = total / count
ZeroDivisionError: division by zero
\`\`\`
1. **Last line:** Gives exact **Error Type** (\`ZeroDivisionError\`) and cause (\`division by zero\`).
2. **Line just above it:** Shows the exact **file, line number (\`line 4\`)**, and offending source code.

---

## 3. Systematic Debugging & Testing Techniques
1. **Minimal Reproduction:** Isolate the failing function or 5 lines of code.
2. **Trace Print / Logging:** Print intermediate variable values & types (\`print("DEBUG:", x, type(x))\`).
3. **Dry-Run Walk:** Compare each line manually with a trace table.
4. **Boundary & Negative Testing:** Always test \`0\`, \`1\`, empty string/list, negative values, and maximum limits—not only one "happy path" case!`,
      keyConcepts: [
        { title: 'Compile-Time vs Runtime vs Logical', explanation: 'SyntaxError/IndentationError prevent execution entirely; Runtime errors crash mid-run; Logical errors exit cleanly with wrong answers.', codeExample: 'if x = 5:  # SyntaxError (before run)\nprint(10/0) # Runtime crash\navg = a+b/2 # Logical bug!' },
        { title: 'Bottom-Up Traceback Reading', explanation: 'Start at the final line of a traceback for Exception Type + reason, then look directly above for File + Line #.', codeExample: 'File "app.py", line 7\nValueError: invalid literal for int()' },
        { title: 'ZeroDivision & Off-By-One Testing', explanation: 'Always test divisor=0, empty inputs, and n=1 alongside normal values after applying any fix.', codeExample: 'if count > 0:\n    avg = total / count' }
      ],
      steps: [
        { num: 1, title: 'Read Error Category Bottom-Up', badge: 'Diagnosis', desc: 'Identify whether the failure is Syntax, Indentation, Runtime Exception, or Logical.', snippet: 'NameError: name "totl" is not defined -> typo!' },
        { num: 2, title: 'Inspect Target & Preceding Line', badge: 'Locate', desc: 'Unclosed parentheses or quotes often trigger a SyntaxError reported on the NEXT line!', snippet: 'print("Hi"\nx = 5  # Error flagged on line 2!' },
        { num: 3, title: 'Inspect Variable States', badge: 'Isolate', desc: 'Trace or print intermediate variable types and values around logical bugs.', snippet: 'print("DEBUG sum=", s, "len=", n)' },
        { num: 4, title: 'Retest Boundary Cases', badge: 'Verify', desc: 'Verify fixed code passes normal, zero, empty, and edge test cases.', snippet: 'Test count=0, count=1, negatives' }
      ],
      syntaxAnatomy: [
        { token: 'SyntaxError', role: 'Grammar / missing : or quote' },
        { token: 'IndentationError', role: 'Misaligned block spacing' },
        { token: 'TypeError / ValueError', role: 'Runtime type/value mismatch' },
        { token: 'NameError / IndexError', role: 'Undefined name / bad index' },
        { token: 'Logical Error', role: 'Runs cleanly, wrong result' }
      ],
      conceptMindMap: {
        icon: '🐞',
        label: 'Errors & Debugging',
        branches: [
          { title: '1. Pre-Run Errors', nodes: ['SyntaxError (: quotes = vs ==)', 'IndentationError (bad spacing)', 'TabError (tabs + spaces)'] },
          { title: '2. Runtime Exceptions', nodes: ['ZeroDivisionError & NameError', 'TypeError vs ValueError', 'IndexError vs KeyError'] },
          { title: '3. Logical Errors', nodes: ['Wrong operator/precedence', 'Off-by-one range limits', 'Accumulator reset inside loop'] },
          { title: '4. Debug Workflow', nodes: ['Bottom-up traceback reading', 'Print / Trace variables', 'Boundary & edge-case tests'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Confusing `ValueError` with `TypeError` or misreading logical bugs',
        wrongCode: 'a, b = 10, 20\navg = a + b / 2   # Outputs 20.0 instead of 15.0 (no error raised!)',
        whyFails: 'Python raises no error on `a + b / 2`, silently computing `10 + (20/2)`. Also, `int("abc")` is ValueError (right type str, bad value), whereas `len(5)` is TypeError (wrong type int).',
        rightTitle: 'Group expressions properly & match exceptions accurately',
        rightCode: 'a, b = 10, 20\navg = (a + b) / 2  # Outputs 15.0 cleanly',
        whyWorks: 'Explicit grouping ensures intended order of operations and structured testing verifies accuracy.'
      }],
      tips: [
        'When Python reports SyntaxError on a completely normal line, inspect the PREVIOUS line for an unclosed `(` or quote!',
        'Quick rule: `TypeError` = incompatible object TYPE (`"a" + 1`); `ValueError` = compatible type (like `str`) with inappropriate VALUE (`int("xyz")`).',
        'A program passing one test case can still hold a hidden Logical Error—always verify boundary cases like zero and negative inputs.'
      ],
      miniCheckpoints: [
        {
          id: 'u7_cp1',
          question: 'Which exception is raised by executing `int("python")` vs `"python" + 3`?',
          options: ['TypeError, then ValueError', 'ValueError, then TypeError', 'SyntaxError, then NameError', 'Both raise TypeError'],
          correctOption: 1,
          explanation: '`int("python")` receives a `str` (expected type) with non-numeric characters -> `ValueError`. `"python" + 3` tries adding `str` and `int` -> `TypeError`.'
        },
        {
          id: 'u7_cp2',
          question: 'A student writes `total = 0` inside a `for` loop instead of before the loop. Which type of error occurs?',
          options: ['SyntaxError', 'IndentationError', 'RuntimeError', 'Logical Error'],
          correctOption: 3,
          explanation: 'The code executes without syntax or runtime crashes, yet resets `total` every iteration and prints the wrong answer—a classic Logical Error.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Parse Check', 'Syntax & Indentation Gate', '🚧', 'Interpreter halts before line 1 runs if colons, brackets, or spacing fail.', 'if x == 5\nprint("Missing :")', 'Failure Time', 'Before execution starts'),
        makeCardStage('Stage 2: Traceback Audit', 'Bottom-Up Diagnosis', '🔎', 'Read final line first for Exception type, then line # directly above.', 'File "test.py", line 3\nNameError: name "tot" undef', 'Root Cause', 'Variable typo on line 3'),
        makeCardStage('Stage 3: Catch Logical Bugs', 'Silent Wrong Answers', '🧪', 'Test boundary values (0, 1, negatives) to uncover precedence/off-by-one bugs.', 'avg = (a + b) / 2\n# vs a + b / 2', 'Protection', 'Trace + Boundary Tests')
      ]
    }),
    exercises: [
      {
        title: 'Classify Syntax, Runtime, Indentation & Logical Errors',
        description: 'Determine the exact Python error category triggered by common faulty snippets.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Classify SyntaxError, IndentationError, ValueError, TypeError, and Logical errors.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'Match the following 3 snippets to their respective outcomes in order:\n1. `if 5 > 2:\nprint("Yes")`\n2. `items = [1, 2]; print(items[2])`\n3. `peri = 2 * 5 + 3` (intended perimeter of 5x3 rectangle)',
          codeSnippet: `# Snippet 1: missing indent\n# Snippet 2: index 2 on 2-element list\n# Snippet 3: missing brackets in 2*(l+w)`,
          options: [
            'SyntaxError, KeyError, Runtime Error',
            'IndentationError, IndexError, Logical Error',
            'IndentationError, TypeError, SyntaxError',
            'Logical Error, IndexError, ValueError'
          ],
          correctOption: 1,
          explanation: 'Missing indent after `:` -> IndentationError; accessing index 2 on length-2 list -> IndexError (Runtime); wrong perimeter grouping runs cleanly with output 13 instead of 16 -> Logical Error.'
        },
        hints: ['Check whether snippet 3 crashes or simply outputs the wrong math value.'],
        xpReward: 20
      },
      {
        title: 'Error Spotting: Syntax & Indentation Rescue',
        description: 'Spot and fix all syntax and indentation bugs in this status-checking script so it runs cleanly and prints `Grade: Pass`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Fix missing colons, `=` vs `==` in conditions, and misaligned block indentation.',
        starterCode: `score = 82
if score >= 50
    grade = "Pass"
   print("Grade:", grade)`,
        solutionCode: `score = 82
if score >= 50:
    grade = "Pass"
    print("Grade:", grade)`,
        testCases: {
          buggyCode: `score = 82
if score >= 50
    grade = "Pass"
   print("Grade:", grade)`,
          errors: [
            { line: 2, description: 'Missing colon `:` at end of `if score >= 50`' },
            { line: 4, description: 'Unindent does not match outer 4-space indentation level (`IndentationError`).' }
          ],
          hint: 'Inspect lines 2 and 4 carefully.',
          solutionCode: `score = 82
if score >= 50:
    grade = "Pass"
    print("Grade:", grade)`,
          explanation: 'Add `:` at the end of line 2 and align line 4 to 4 spaces matching line 3.'
        },
        hints: ['Line 2 needs `:` and line 4 needs 4 spaces of indentation.'],
        xpReward: 20
      },
      {
        title: 'Error Spotting: Fix Logical Precedence & Runtime Crash',
        description: 'The script below intends to calculate the average of non-zero test scores safely (skipping division if `count == 0`). Fix both the logical precedence bug and runtime `ZeroDivisionError` bug so it prints `Avg: 80.0` (with test scores `[80, 70, 90]`, count `3`, or tests safe zero guard).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Diagnose operator precedence logical bugs and ZeroDivisionError guards.',
        starterCode: `a, b, c = 80, 70, 90
count = 3
avg = a + b + c / count
print("Avg:", avg)`,
        solutionCode: `a, b, c = 80, 70, 90
count = 3
avg = (a + b + c) / count if count > 0 else 0.0
print("Avg:", avg)`,
        testCases: {
          buggyCode: `a, b, c = 80, 70, 90
count = 3
avg = a + b + c / count
print("Avg:", avg)`,
          errors: [
            { line: 3, description: 'Missing parentheses around `(a + b + c)` and no `count > 0` division guard.' }
          ],
          hint: 'Line 3 computes `80 + 70 + (90 / 3) = 180.0` instead of `(80 + 70 + 90) / 3 = 80.0`!',
          solutionCode: `a, b, c = 80, 70, 90
count = 3
avg = (a + b + c) / count if count > 0 else 0.0
print("Avg:", avg)`,
          explanation: 'Wrap `(a + b + c)` in parentheses and guard `count > 0` before dividing.'
        },
        hints: ['Wrap `a + b + c` in parentheses on line 3.'],
        xpReward: 25
      },
      {
        title: 'Traceback Investigation Case Study',
        description: 'Analyze real Python runtime tracebacks to determine root causes and clean fixes.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'case_study',
        bloomsLevel: 'analyze',
        learningObjective: 'Read Python tracebacks accurately and choose targeted fixes.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          scenarioTitle: 'Grading Portal Crash Investigation',
          scenarioContext: `During batch testing of a student grading utility, two runtime tracebacks were captured:\n\n**Log A:**\n\`\`\`text\nTraceback (most recent call last):\n  File "grader.py", line 11, in <module>\n    total_bonus = bonus_score + 5\nNameError: name 'bonus_score' is not defined\n\`\`\`\n\n**Log B:**\n\`\`\`text\nTraceback (most recent call last):\n  File "grader.py", line 19, in <module>\n    print("Result: " + avg)\nTypeError: can only concatenate str (not "float") to str\n\`\`\``,
          questions: [
            {
              id: 'q1',
              prompt: 'In Log A, what caused `NameError` on line 11?',
              options: [
                '`bonus_score` had a decimal value',
                'Missing colon on line 10',
                '`bonus_score` was never assigned (or misspelled) before line 11 read it',
                '5 cannot be added inside a script'
              ],
              correctOption: 2,
              explanation: 'NameError occurs whenever Python tries to read a variable identifier that has not yet been bound in scope.'
            },
            {
              id: 'q2',
              prompt: 'Which fix resolves Log B (`TypeError`) cleanly while preserving decimal formatting?',
              options: [
                'Remove `print()` entirely',
                'Change `+ avg` to `print(f"Result: {avg}")` or `print("Result:", avg)`',
                'Replace `avg` with `int()` without printing',
                'Indent line 19 by 4 spaces'
              ],
              correctOption: 1,
              explanation: '`+` requires two strings; using comma separation or an f-string converts `avg` seamlessly.'
            }
          ]
        },
        hints: ['Read the final line of each traceback carefully.'],
        xpReward: 25
      }
    ]
  }
];

module.exports = { unitsPart1, buildTheoryJson, makeCardStage };
