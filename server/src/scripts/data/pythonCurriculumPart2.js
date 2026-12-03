// Part 2 of Foundational Python Curriculum: Units 8, 9, and 10
// Covers Conditionals (all 9 programs), Iterative Statements (all 13 programs),
// and Strings (all 24 prescribed methods + all 10 programs).

const { buildTheoryJson, makeCardStage } = require('./pythonCurriculumPart1');

const unitsPart2 = [
  // =========================================================================
  // UNIT 8: CONDITIONAL STATEMENTS
  // =========================================================================
  {
    unitNumber: 8,
    title: 'Conditional Statements',
    expectedHours: 4.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master decision-making and selective execution in Python using if, if-else, if-elif-else ladders, nested conditionals, compound logical/relational conditions, and conditional flowcharts—then implement classic problems including divisibility, leap years, grade classification, 3-number sorting, and slab-based billing.',
      content: `# Unit 8: Conditional Statements

By default, Python executes statements top-to-bottom (**sequential execution**). **Conditional statements** let programs choose distinct execution paths depending on runtime truth values.

---

## 1. Decision Forms in Python

### A. Simple \`if\`
Runs an indented block **only when** its condition is truthy:
\`\`\`python
if temp > 35:
    print("Heat Alert")
\`\`\`

### B. \`if-else\` (Two-Way Branch)
Executes the \`if\` block when True; otherwise executes \`else\`:
\`\`\`python
if num % 2 == 0:
    print("Even")
else:
    print("Odd")
\`\`\`

### C. \`if-elif-else\` Ladder (Multi-Way Exclusive Branch)
Evaluates conditions strictly **top to bottom** and executes **only the first True branch**. Order matters from tightest/highest threshold down (or lowest up)!
\`\`\`python
if marks >= 90:
    grade = "A"
elif marks >= 80:
    grade = "B"
elif marks >= 70:
    grade = "C"
elif marks >= 60:
    grade = "D"
else:
    grade = "F"
\`\`\`

### D. Nested \`if\` & Compound Logical Conditions
Place an \`if\` inside another \`if\` when a secondary test applies conditionally, or combine tests with \`and\`, \`or\`, \`not\`:
\`\`\`python
# Leap year rule using compound condition
if (year % 400 == 0) or (year % 4 == 0 and year % 100 != 0):
    print("Leap Year")
else:
    print("Not Leap Year")
\`\`\`

---

## 2. Conditional Flowchart Pattern
\`\`\`text
        / INPUT marks /
               |
               v
      < marks >= 90 ? >--- Yes ---> [ grade = "A" ]
               |                          |
               No                         |
               v                          |
      < marks >= 80 ? >--- Yes ---> [ grade = "B" ]
               |                          |
               No                         |
               v                          |
         [ grade = "C" ]                  |
               |                          |
               +------------>+<-----------+
                             |
                             v
                       / PRINT grade /
\`\`\`

---

## 3. Core Conditional Problem Patterns Covered in Labs
1. **Sign classification:** Positive, Negative, or Zero
2. **Parity:** Even or Odd (\`n % 2 == 0\`)
3. **Extrema:** Largest of 2 numbers & Largest of 3 numbers
4. **Magnitude:** Absolute value (\`if n < 0: n = -n\`)
5. **Divisibility:** Checking \`a % b == 0\` (guarding \`b == 0\`)
6. **Calendar Logic:** Leap year divisibility by 4, 100, and 400
7. **Slab Grading:** Exclusive \`if-elif-else\` grade boundaries
8. **Three-Number Sorting:** Ordering \`a, b, c\` ascending using comparisons
9. **Electricity Slab Billing:** Progressive tiered rate calculation`,
      keyConcepts: [
        { title: 'if-elif-else Top-Down Priority', explanation: 'Python stops at the FIRST matching branch in an if-elif-else chain; independent if blocks test every condition separately.', codeExample: 'if n >= 90: g = "A"\nelif n >= 80: g = "B"  # only runs if n < 90' },
        { title: 'Leap Year Divisibility Logic', explanation: 'Centuries (divisible by 100) are leap years ONLY if also divisible by 400 (e.g., 1900 is NOT leap; 2000 IS leap).', codeExample: 'is_leap = (y % 400 == 0) or (y % 4 == 0 and y % 100 != 0)' },
        { title: 'Progressive Slab Calculation', explanation: 'Slab billing charges only units falling inside each tier iteratively rather than applying the highest rate to all units.', codeExample: 'if u > 200:\n    bill += (u - 200) * 4.0' }
      ],
      steps: [
        { num: 1, title: 'Draw Branch Flowchart', badge: 'Logic', desc: 'Map exclusive conditions onto Decision Diamonds with clear True/False arrows.', snippet: '< n > 0 ? > -> Pos | < n < 0 ? > -> Neg | Else Zero' },
        { num: 2, title: 'Order Threshold Ranges', badge: 'elif Order', desc: 'Arrange descending thresholds (>=90, >=80, ...) so higher grades match before lower ones.', snippet: 'if m >= 90: ... elif m >= 80: ...' },
        { num: 3, title: 'Combine or Nest Constraints', badge: 'Compound', desc: 'Use `and`/`or` for multi-factor checks like leap years or triangles.', snippet: 'if (y % 400 == 0) or (y % 4 == 0 and y % 100 != 0):' },
        { num: 4, title: 'Test Boundary Points', badge: 'Verify', desc: 'Test exact boundary inputs like 0, 90, 1900, 2000, and equal numbers.', snippet: 'Test y=1900 (Not Leap), y=2000 (Leap), u=100, u=201' }
      ],
      syntaxAnatomy: [
        { token: 'if cond:', role: 'Primary test + required colon' },
        { token: 'elif cond:', role: 'Chained fallback test' },
        { token: 'else:', role: 'Default when all fail' },
        { token: 'a <= b <= c', role: 'Chained numeric range' },
        { token: 'cond1 and cond2', role: 'Both must be True' }
      ],
      conceptMindMap: {
        icon: '🔀',
        label: 'Conditional Statements',
        branches: [
          { title: '1. Control Forms', nodes: ['Sequential vs Selective', 'if & if-else', 'if-elif-else ladder & Nested if'] },
          { title: '2. Compound Conditions', nodes: ['Logical and, or, not', 'Chained relational bounds', 'Truthiness of non-bools'] },
          { title: '3. Flowcharts', nodes: ['Decision Diamond routing', 'Mutually exclusive branches', 'Guaranteed termination path'] },
          { title: '4. Classic Programs', nodes: ['Parity, Sign, Abs, Divisibility', 'Largest of 2/3 & Sort 3', 'Leap Year, Grades, Electricity Bill'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Using multiple `if` statements instead of `elif` or reversing range order',
        wrongCode: 'if marks >= 60: grade = "D"\nif marks >= 90: grade = "A"  # Overwrites only by luck\n# Worse: if >= 60 ... elif >= 90 -> >=90 NEVER runs!',
        whyFails: 'An `if-elif` chain exits on the first True test; placing `>= 60` before `>= 90` traps a score of 95 inside Grade D forever!',
        rightTitle: 'Order `elif` branches strictly from highest boundary down',
        rightCode: 'if marks >= 90: grade = "A"\nelif marks >= 80: grade = "B"\nelif marks >= 60: grade = "D"\nelse: grade = "F"',
        whyWorks: 'Mutually exclusive descending thresholds ensure every score receives exactly one accurate grade.'
      }],
      tips: [
        'Century years divisible by 100 but NOT 400 (like 1900, 2100) are NOT leap years—never write `year % 4 == 0` alone!',
        'In progressive electricity slab bills, subtract lower slab units tier-by-tier instead of multiplying all units by the top slab rate.',
        'Always check divisor `!= 0` before checking `a % b == 0` in divisibility checks.'
      ],
      miniCheckpoints: [
        {
          id: 'u8_cp1',
          question: 'Which condition causes `year = 1900` to fail the leap year test cleanly?',
          options: ['1900 % 4 == 0 is False', '1900 % 400 != 0 while 1900 % 100 == 0', '1900 is odd', 'Python cannot modulo 1900'],
          correctOption: 1,
          explanation: '1900 is divisible by 4 AND 100, so `(y % 400 == 0) or (y % 4 == 0 and y % 100 != 0)` returns False because it is not divisible by 400.'
        },
        {
          id: 'u8_cp2',
          question: 'What is printed if `x = 12` executes:\n`if x > 5: print("A")`\n`elif x > 10: print("B")`',
          options: ['A and B', 'Only A', 'Only B', 'Nothing'],
          correctOption: 1,
          explanation: 'Because `x > 5` is True first, `elif x > 10` is skipped entirely in an `if-elif` ladder.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Decision Gate', 'Single Diamond test', '💎', 'Program evaluates the boolean guard once and picks one branch.', 'if n % 2 == 0:\n    print("Even")', 'Branch Taken', 'Exclusive block runs'),
        makeCardStage('Stage 2: Elif Priority Ladder', 'First True branch wins', '🪜', 'Conditions evaluate strictly top-to-bottom; remaining elif/else skip.', 'if m >= 90: "A"\nelif m >= 80: "B"', 'm = 92', 'Selects "A" and skips "B"'),
        makeCardStage('Stage 3: Nested & Slab Logic', 'Multi-rule breakdown', '⚡', 'Compute complex calendar & progressive billing tiers accurately.', 'units = 250\n100*1.5 + 100*2.5 + 50*4.0', 'Slab Total', '600.00')
      ]
    }),
    exercises: [
      {
        title: 'Dry-Run Trace: Nested Conditional & Elif Routing',
        description: 'Trace `x`, `y`, and `res` for 3 sequential branch checks below (**3** rows, one per final assigned step or pass test case `a=15, b=10, c=25`). Actually let us trace loop/step snapshots cleanly across lines **1, 2, 3**.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace nested `if-elif-else` variable updates step by step.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `x, y, res = 12, 5, 0
if x > 10: res += y        # Step 1
if x % 2 == 0:             # Step 2
    if y > 6: res += 10
    else: res += 3
elif x > 0: res = -1       # Step 3 (checked?)`,
          tableHeaders: ['Step', 'Branch Taken', 'res (after)'],
          expectedRows: [
            ['1', 'True', '5'],
            ['2', 'else', '8'],
            ['3', 'skipped', '8']
          ],
          explanation: 'Step 1 adds y (5). Step 2 enters `x % 2 == 0`, fails `y > 6`, so enters `else` (`res = 8`). Step 3 `elif` is tied to Step 2 and skipped.'
        },
        hints: ['Notice the `elif` on Step 3 belongs to `if x % 2 == 0:`, which already succeeded!'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: `if-elif-else` vs Independent `if` Statements',
        description: 'Evaluate why mutually exclusive numeric intervals require `elif` ordering.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Compare chained `elif` vs separate `if` checks.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Using `elif` instead of separate `if` statements ensures at most one branch runs in a grade ladder.',
          reason: 'In an `if-elif-else` block, once any condition evaluates to `True`, Python skips evaluating all remaining `elif` and `else` conditions in that chain.',
          correctOption: 0,
          explanation: 'Both A and R are true, and skipping remaining branches upon the first match is why `if-elif-else` guarantees mutual exclusivity.'
        },
        hints: ['Think about what happens when `marks = 95` hits separate `if >= 90` and `if >= 80`.'],
        xpReward: 15
      },
      {
        title: 'Program: Positive, Negative, or Zero',
        description: 'Read an integer `n` from input and print exactly `Positive` if `n > 0`, `Negative` if `n < 0`, or `Zero` if `n == 0`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Use if-elif-else for 3-way sign classification.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
if n > 0:
    print("Positive")
elif n < 0:
    print("Negative")
else:
    print("Zero")`,
        testCases: [
          { input: '14', expectedOutput: 'Positive', isHidden: false },
          { input: '-7', expectedOutput: 'Negative', isHidden: false },
          { input: '0', expectedOutput: 'Zero', isHidden: false }
        ],
        hints: ['Check `n > 0`, `elif n < 0`, and `else`.'],
        xpReward: 20
      },
      {
        title: 'Program: Even or Odd Check',
        description: 'Read an integer `n` and print `Even` if divisible by `2`, otherwise print `Odd`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Apply modulus `%` inside `if-else`.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
if n % 2 == 0:
    print("Even")
else:
    print("Odd")`,
        testCases: [
          { input: '24', expectedOutput: 'Even', isHidden: false },
          { input: '17', expectedOutput: 'Odd', isHidden: false },
          { input: '-8', expectedOutput: 'Even', isHidden: true },
          { input: '0', expectedOutput: 'Even', isHidden: true }
        ],
        hints: ['Use `n % 2 == 0`.'],
        xpReward: 20
      },
      {
        title: 'Program: Largest of Two Numbers',
        description: 'Read two integers `a` and `b` on separate lines. Print the larger number (if equal, print either value).',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Compare two inputs with `if-else`.',
        starterCode: `a = int(input())
b = int(input())
`,
        solutionCode: `a = int(input())
b = int(input())
if a >= b:
    print(a)
else:
    print(b)`,
        testCases: [
          { input: '15\n42', expectedOutput: '42', isHidden: false },
          { input: '99\n12', expectedOutput: '99', isHidden: false },
          { input: '-3\n-3', expectedOutput: '-3', isHidden: true }
        ],
        hints: ['Print `a` if `a >= b` else `b`.'],
        xpReward: 20
      },
      {
        title: 'Program: Largest of Three Numbers',
        description: 'Read three integers `a`, `b`, and `c` on separate lines and print the largest using conditional logic.',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Find maximum among 3 values via `if-elif-else` or nested `if`.',
        starterCode: `a = int(input())
b = int(input())
c = int(input())
`,
        solutionCode: `a = int(input())
b = int(input())
c = int(input())
if a >= b and a >= c:
    print(a)
elif b >= a and b >= c:
    print(b)
else:
    print(c)`,
        testCases: [
          { input: '10\n25\n18', expectedOutput: '25', isHidden: false },
          { input: '-5\n-1\n-9', expectedOutput: '-1', isHidden: false },
          { input: '7\n7\n3', expectedOutput: '7', isHidden: true }
        ],
        hints: ['Use `>=` instead of strict `>` so tied largest values are handled accurately!'],
        xpReward: 25
      },
      {
        title: 'Program: Absolute Value Without `abs()`',
        description: 'Read an integer `n` and print its absolute (non-negative) value using a conditional statement (do not rely on `abs()`).',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Flip sign conditionally for negative inputs.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
if n < 0:
    print(-n)
else:
    print(n)`,
        testCases: [
          { input: '-27', expectedOutput: '27', isHidden: false },
          { input: '19', expectedOutput: '19', isHidden: false },
          { input: '0', expectedOutput: '0', isHidden: true }
        ],
        hints: ['If `n < 0`, negate it with `-n`.'],
        xpReward: 20
      },
      {
        title: 'Program: Divisibility Checker',
        description: 'Read two integers `a` and `b` on separate lines. If `b == 0`, print `Division by zero not allowed`. Otherwise print `Divisible` if `a` is divisible by `b`, else `Not Divisible`.',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Check divisibility safely while preventing ZeroDivisionError.',
        starterCode: `a = int(input())
b = int(input())
`,
        solutionCode: `a = int(input())
b = int(input())
if b == 0:
    print("Division by zero not allowed")
elif a % b == 0:
    print("Divisible")
else:
    print("Not Divisible")`,
        testCases: [
          { input: '36\n6', expectedOutput: 'Divisible', isHidden: false },
          { input: '37\n6', expectedOutput: 'Not Divisible', isHidden: false },
          { input: '10\n0', expectedOutput: 'Division by zero not allowed', isHidden: true }
        ],
        hints: ['Always test `b == 0` BEFORE evaluating `a % b`.'],
        xpReward: 25
      },
      {
        title: 'Program: Leap Year Verifier',
        description: 'Read a 4-digit integer `year`. Print `Leap Year` if it satisfies calendar leap rules (divisible by 400, OR divisible by 4 and not 100); otherwise print `Not Leap Year`.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Implement compound calendar conditions accurately.',
        starterCode: `year = int(input())
`,
        solutionCode: `year = int(input())
if (year % 400 == 0) or (year % 4 == 0 and year % 100 != 0):
    print("Leap Year")
else:
    print("Not Leap Year")`,
        testCases: [
          { input: '2024', expectedOutput: 'Leap Year', isHidden: false },
          { input: '1900', expectedOutput: 'Not Leap Year', isHidden: false },
          { input: '2000', expectedOutput: 'Leap Year', isHidden: false },
          { input: '2023', expectedOutput: 'Not Leap Year', isHidden: true }
        ],
        hints: ['Verify century boundary cases: 1900 (Not Leap) vs 2000 (Leap).'],
        xpReward: 25
      },
      {
        title: 'Program: Grade Calculation Ladder',
        description: 'Read integer `marks` (`0` to `100`). Print:\n- `Invalid` if `marks < 0` or `marks > 100`\n- `A` for `>= 90`\n- `B` for `80–89`\n- `C` for `70–79`\n- `D` for `60–69`\n- `F` for `< 60`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Design ordered `if-elif-else` grade ladders with input range validation.',
        starterCode: `marks = int(input())
`,
        solutionCode: `marks = int(input())
if marks < 0 or marks > 100:
    print("Invalid")
elif marks >= 90:
    print("A")
elif marks >= 80:
    print("B")
elif marks >= 70:
    print("C")
elif marks >= 60:
    print("D")
else:
    print("F")`,
        testCases: [
          { input: '92', expectedOutput: 'A', isHidden: false },
          { input: '80', expectedOutput: 'B', isHidden: false },
          { input: '55', expectedOutput: 'F', isHidden: false },
          { input: '105', expectedOutput: 'Invalid', isHidden: true }
        ],
        hints: ['Validate `marks < 0 or marks > 100` first, then go downward from `>= 90`.'],
        xpReward: 25
      },
      {
        title: 'Program: Sorting Three Numbers Using Conditionals',
        description: 'Read three integers `a`, `b`, and `c` on separate lines. Sort them in ascending order using `if` comparisons/swaps (without calling `sort()` or `sorted()`) and print them on one line separated by spaces.',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Order 3 values strictly using pairwise conditional swaps or nested branches.',
        starterCode: `a = int(input())
b = int(input())
c = int(input())
# Sort a <= b <= c using conditionals only
`,
        solutionCode: `a = int(input())
b = int(input())
c = int(input())
if a > b:
    a, b = b, a
if a > c:
    a, c = c, a
if b > c:
    b, c = c, b
print(a, b, c)`,
        testCases: [
          { input: '30\n10\n20', expectedOutput: '10 20 30', isHidden: false },
          { input: '-5\n-1\n-10', expectedOutput: '-10 -5 -1', isHidden: false },
          { input: '8\n8\n2', expectedOutput: '2 8 8', isHidden: true }
        ],
        hints: ['Three sequential swaps: `(a, b)`, `(a, c)` puts smallest in `a`, then `(b, c)` orders the remaining pair!'],
        xpReward: 30
      },
      {
        title: 'Program: Electricity Bill Slab Calculator',
        description: 'Read integer electricity `units` consumed (`>= 0`). Calculate total bill using progressive slabs:\n- First `100` units: `1.50` per unit\n- Next `100` units (`101–200`): `2.50` per unit\n- Next `100` units (`201–300`): `4.00` per unit\n- Above `300` units: `5.00` per unit\n\nPrint the final amount rounded to 2 decimal places (`Bill: <amount>`).',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Compute progressive slab tariffs with `if-elif-else` brackets.',
        starterCode: `units = int(input())
`,
        solutionCode: `units = int(input())
if units <= 100:
    bill = units * 1.50
elif units <= 200:
    bill = 100 * 1.50 + (units - 100) * 2.50
elif units <= 300:
    bill = 100 * 1.50 + 100 * 2.50 + (units - 200) * 4.00
else:
    bill = 100 * 1.50 + 100 * 2.50 + 100 * 4.00 + (units - 300) * 5.00
print(f"Bill: {bill:.2f}")`,
        testCases: [
          { input: '80', expectedOutput: 'Bill: 120.00', isHidden: false },
          { input: '250', expectedOutput: 'Bill: 600.00', isHidden: false },
          { input: '350', expectedOutput: 'Bill: 1050.00', isHidden: true }
        ],
        hints: ['For 250 units: 100*1.5 + 100*2.5 + 50*4.0 = 150 + 250 + 200 = 600.00.'],
        xpReward: 30
      }
    ]
  },

  // =========================================================================
  // UNIT 9: ITERATIVE STATEMENTS
  // =========================================================================
  {
    unitNumber: 9,
    title: 'Iterative Statements',
    expectedHours: 5.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master repetition in Python with for loops, while loops, range() sequences, break and continue loop controls, nested loops, avoiding infinite loops, and dry-run loop analysis—across multiplication tables, factorials, Fibonacci sequences, primes, Armstrong/palindrome numbers, digit decomposition, star/number patterns, and mathematical series.',
      content: `# Unit 9: Iterative Statements

**Iteration (loops)** repeats a block of code multiple times until a task finishes or a condition turns False.

---

## 1. \`for\` Loop & \`range()\`
Used when iterating over a known sequence or count:
- \`range(stop)\`: \`0\` up to \`stop - 1\`
- \`range(start, stop)\`: \`start\` up to \`stop - 1\`
- \`range(start, stop, step)\`: increments by \`step\` (negative step counts backward!)

\`\`\`python
for i in range(1, 6):       # 1, 2, 3, 4, 5 (stop 6 excluded!)
    print(i, end=" ")

for j in range(10, 0, -3):  # 10, 7, 4, 1
    print(j, end=" ")
\`\`\`

---

## 2. \`while\` Loop & Infinite Loops
Condition-controlled loop repeating **while** condition stays truthy:
\`\`\`python
n = 1234
total = 0
while n > 0:         # Loop condition
    total += n % 10  # Extract last digit
    n //= 10         # Update loop variable!
\`\`\`
**Infinite Loop Hazard:** Forgetting to update the loop variable inside \`while\` makes the condition stay \`True\` forever until timeout or manual \`break\`.

---

## 3. Loop Control: \`break\`, \`continue\`, and Loop-\`else\`
| Statement | Effect inside Loop |
|---|---|
| **\`break\`** | Immediately exits the **enclosing loop**, skipping any remaining iterations **and** the loop's \`else\` clause |
| **\`continue\`** | Skips the **rest of the current iteration** and jumps directly to the next iteration/condition test |
| **\`else:\` on loop** | Executes **ONLY** if the loop terminated naturally (NEVER triggered by \`break\`) |

\`\`\`python
# Prime check using loop-else
for d in range(2, int(n ** 0.5) + 1):
    if n % d == 0:
        print("Not Prime")
        break
else:
    if n > 1:
        print("Prime")
\`\`\`

---

## 4. Nested Loops & Pattern Generation
An outer loop handles **rows** while an inner loop handles **columns/stars** per row:
\`\`\`python
for r in range(1, 5):          # Rows 1..4
    for c in range(1, r + 1):  # Columns 1..r
        print(c, end=" ")
    print()                    # Newline after each row
\`\`\`

---

## 5. Mathematical Series & Digit Algorithms
- **Reverse / Palindrome / Armstrong / Sum / Count digits:** Repeatedly peel the last digit via \`d = num % 10\` and shrink via \`num //= 10\` inside \`while num > 0:\` (remember to save a copy \`orig = n\` before modifying \`n\`!).
- **Series Sums:** Maintain running numerator/power/factorial terms iteratively (\`term *= x / i\`) so nested recalculation isn't needed.`,
      keyConcepts: [
        { title: 'range() Stop-Excluded Rule', explanation: 'range(a, b) includes a and excludes b. Negative step requires start > stop.', codeExample: 'list(range(2, 10, 2))   # [2, 4, 6, 8]\nlist(range(5, 0, -1))   # [5, 4, 3, 2, 1]' },
        { title: 'break vs continue vs Loop-else', explanation: 'break exits the loop immediately (skipping loop-else); continue skips only the remainder of the current pass.', codeExample: 'for i in range(4):\n    if i == 2: continue  # prints 0,1,3' },
        { title: 'Digit-Peeling Loop Template', explanation: 'Save original n in temp = n, then loop while temp > 0 extracting digit = temp % 10 and updating temp //= 10.', codeExample: 'rev = 0\nwhile temp > 0:\n    rev = rev * 10 + (temp % 10)\n    temp //= 10' }
      ],
      steps: [
        { num: 1, title: 'Select for vs while', badge: 'Loop Choice', desc: 'Use `for` for fixed counts/sequences via range(); use `while` when termination depends on state like `n > 0`.', snippet: 'for i in range(1, n+1): vs while n > 0:' },
        { num: 2, title: 'Initialize Accumulators Outside', badge: 'State', desc: 'Set total=0, fact=1, or a, b = 0, 1 BEFORE entering the loop.', snippet: 'fact = 1\nfor i in range(1, n+1): fact *= i' },
        { num: 3, title: 'Guarantee Loop Progress', badge: 'Termination', desc: 'In `while` loops, ensure every path updates the condition variable (even before `continue`!).', snippet: 'n //= 10  # Shrink toward 0' },
        { num: 4, title: 'Dry-Run Outer & Inner Loops', badge: 'Tracing', desc: 'Build a trace table tracking iteration index, condition, and accumulators before running.', snippet: 'Row 1 -> 1 col; Row 2 -> 2 cols' }
      ],
      syntaxAnatomy: [
        { token: 'range(1, n+1)', role: 'Generates 1 through n inclusive' },
        { token: 'while cond:', role: 'Condition-driven loop' },
        { token: 'break', role: 'Exits loop early' },
        { token: 'continue', role: 'Skips to next iteration' },
        { token: 'for-else', role: 'Runs if no break occurred' }
      ],
      conceptMindMap: {
        icon: '🔁',
        label: 'Iterative Statements',
        branches: [
          { title: '1. Loop Constructs', nodes: ['for + range(start, stop, step)', 'while condition loop', 'Nested row/column loops'] },
          { title: '2. Control & Pitfalls', nodes: ['break (full exit)', 'continue (next iteration)', 'Infinite loops & loop-else'] },
          { title: '3. Digit Algorithms', nodes: ['Reverse & Palindrome number', 'Armstrong & Prime check', 'Sum & Count of digits'] },
          { title: '4. Series & Patterns', nodes: ['Tables, Sum, Factorial, Fibonacci', 'Star & Number triangles', 'Power/Factorial series'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Infinite loop from missing update, or forgetting `temp = n` in Palindrome check',
        wrongCode: 'n = 121\nrev = 0\nwhile n > 0:\n    rev = rev * 10 + n % 10\n    n //= 10\nprint(rev == n)   # Always False! n became 0!',
        whyFails: 'Dividing `n //= 10` reduces `n` to `0` by loop end, so comparing `rev == n` checks `121 == 0`!',
        rightTitle: 'Preserve original value in `orig = n` before peeling digits',
        rightCode: 'n = 121\norig = n; rev = 0\nwhile n > 0:\n    rev = rev * 10 + n % 10\n    n //= 10\nprint(rev == orig)  # True',
        whyWorks: 'Comparing against the saved `orig` preserves the initial input throughout destructive digit extraction.'
      }],
      tips: [
        'In `range(a, b)`, `b` is NEVER reached—to include `n`, always write `range(1, n + 1)`.',
        'Counting digits of `n = 0` via `while n > 0:` gives `0` unless handled specially—always test `n = 0` -> `1 digit`!',
        'In a `while` loop, calling `continue` BEFORE incrementing the counter causes an infinite loop!'
      ],
      miniCheckpoints: [
        {
          id: 'u9_cp1',
          question: 'How many times does `for i in range(10, 2, -3):` execute, and what are the values of `i`?',
          options: ['4 times: 10, 7, 4, 1', '3 times: 10, 7, 4', '2 times: 10, 7', 'Infinite loop'],
          correctOption: 1,
          explanation: 'Starts at 10, steps by -3 -> 10, 7, 4. Next would be 1, which is not > 2, so the loop stops after 3 iterations.'
        },
        {
          id: 'u9_cp2',
          question: 'When does the `else:` block attached to a `for` loop execute?',
          options: ['Only when `break` triggers inside the loop', 'Every single iteration', 'Only when the loop finishes normally without executing `break`', 'Only if the loop ran zero times'],
          correctOption: 2,
          explanation: 'A loop `else` clause runs whenever the loop terminates normally by exhausting its iterable/condition (never if exited via `break`).'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: for & range()', 'Counting up and down', '🔢', 'range(start, stop, step) stops strictly before `stop`.', 'for i in range(1, 5):\n    print(i * i)', 'Sequence', '1, 4, 9, 16'),
        makeCardStage('Stage 2: break vs continue', 'Loop flow control', '⏭️', 'continue skips to the next pass; break exits the loop immediately.', 'for x in [1,2,3,4]:\n    if x==2: continue\n    if x==4: break', 'Printed Values', '1  then  3'),
        makeCardStage('Stage 3: Digit Peeling Loop', 'while temp > 0', '🧮', 'Modulo 10 extracts ones digit; floor division // 10 removes it.', '123 -> d=3, n=12\n-> d=2, n=1 -> d=1', 'Digit Sum / Rev', '6  /  321')
      ]
    }),
    exercises: [
      {
        title: 'Dry-Run Trace: Loop Control with `continue` and `break`',
        description: 'Trace `i`, `action`, and cumulative `total` for **4** loop iterations below (`range(1, 7)` stops at `break`).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Dry-run `for` loop iterations featuring `continue` and `break`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `total = 0
for i in range(1, 7):
    if i % 2 == 0:
        continue
    if i == 5:
        break
    total += i`,
          tableHeaders: ['i', 'action', 'total (after)'],
          expectedRows: [
            ['1', 'add', '1'],
            ['2', 'continue', '1'],
            ['3', 'add', '4'],
            ['4', 'continue', '4']
          ],
          explanation: 'i=1 adds (total=1); i=2 skips via continue (1); i=3 adds (total=4); i=4 skips via continue (4); then i=5 triggers break before adding.'
        },
        hints: ['Fill rows for `i = 1, 2, 3, 4` (`action` values: `add` or `continue`). On `i=5` it breaks immediately.'],
        xpReward: 25
      },
      {
        title: 'Debug Infinite Loop & Premature Return Bug',
        description: 'Fix the infinite `while` loop bug so the snippet sums numbers `1` through `5` cleanly and prints `Sum: 15`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Detect missing loop counter update causing infinite while execution.',
        starterCode: `i = 1
total = 0
while i <= 5:
    total += i
print("Sum:", total)`,
        solutionCode: `i = 1
total = 0
while i <= 5:
    total += i
    i += 1
print("Sum:", total)`,
        testCases: {
          buggyCode: `i = 1
total = 0
while i <= 5:
    total += i
print("Sum:", total)`,
          errors: [{ line: 3, description: 'While loop never increments `i`, causing an infinite loop.' }],
          hint: 'Add `i += 1` inside the `while` loop body after `total += i`.',
          solutionCode: `i = 1
total = 0
while i <= 5:
    total += i
    i += 1
print("Sum:", total)`,
          explanation: 'Because `i` remained 1 forever, `i <= 5` never became False. Adding `i += 1` ensures finite termination.'
        },
        hints: ['Increment `i` inside the `while` block!'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: `break` vs `continue` & Loop `else`',
        description: 'Analyze loop-`else` semantics when `break` executes inside a search loop.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Explain loop-`else` interaction with `break`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'When a `break` statement runs inside a `for` loop, the attached `else:` clause does NOT execute.',
          reason: 'A loop `else:` block runs only after the loop exhausts all iterations normally without encountering `break`.',
          correctOption: 0,
          explanation: 'Both A and R are true, and R directly explains the condition under which Python skips a loop-`else` clause.'
        },
        hints: ['Consider the difference between normal loop completion and early `break` exit.'],
        xpReward: 20
      },
      {
        title: 'Program: Multiplication Table Generator',
        description: 'Read an integer `n` and print its multiplication table from `1` to `10` in the format:\n`<n> x 1 = <val>` ... `<n> x 10 = <val>`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Iterate fixed range with `for` loop to format multiplication tables.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
for i in range(1, 11):
    print(f"{n} x {i} = {n * i}")`,
        testCases: [
          {
            input: '5',
            expectedOutput: '5 x 1 = 5\n5 x 2 = 10\n5 x 3 = 15\n5 x 4 = 20\n5 x 5 = 25\n5 x 6 = 30\n5 x 7 = 35\n5 x 8 = 40\n5 x 9 = 45\n5 x 10 = 50',
            isHidden: false
          },
          {
            input: '3',
            expectedOutput: '3 x 1 = 3\n3 x 2 = 6\n3 x 3 = 9\n3 x 4 = 12\n3 x 5 = 15\n3 x 6 = 18\n3 x 7 = 21\n3 x 8 = 24\n3 x 9 = 27\n3 x 10 = 30',
            isHidden: true
          }
        ],
        hints: ['Use `range(1, 11)` and an f-string with lowercase `x`.'],
        xpReward: 20
      },
      {
        title: 'Program: Sum of First N Natural Numbers',
        description: 'Read a non-negative integer `n` and compute the sum `1 + 2 + ... + n` using a loop. Print the integer sum.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Use accumulator pattern with `for` loop.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
total = 0
for i in range(1, n + 1):
    total += i
print(total)`,
        testCases: [
          { input: '10', expectedOutput: '55', isHidden: false },
          { input: '5', expectedOutput: '15', isHidden: false },
          { input: '0', expectedOutput: '0', isHidden: true }
        ],
        hints: ['Initialize `total = 0` before looping over `range(1, n + 1)`.'],
        xpReward: 20
      },
      {
        title: 'Program: Factorial of a Number',
        description: 'Read a non-negative integer `n` (`n >= 0`) and print its factorial `n!` iteratively (`0! = 1`).',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Implement multiplicative accumulator loop handling `0! = 1`.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
fact = 1
for i in range(1, n + 1):
    fact *= i
print(fact)`,
        testCases: [
          { input: '5', expectedOutput: '120', isHidden: false },
          { input: '0', expectedOutput: '1', isHidden: false },
          { input: '7', expectedOutput: '5040', isHidden: true }
        ],
        hints: ['Start `fact = 1`; if `n == 0`, the loop runs 0 times and prints `1`.'],
        xpReward: 25
      },
      {
        title: 'Program: Fibonacci Series (First N Terms)',
        description: 'Read an integer `n` (`n >= 1`) and print the first `n` terms of the Fibonacci sequence starting at `0, 1, 1, 2, 3...` on a single line separated by spaces.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Track sliding adjacent pairs `(a, b = b, a + b)` in a loop.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
a, b = 0, 1
out = []
for _ in range(n):
    out.append(str(a))
    a, b = b, a + b
print(" ".join(out))`,
        testCases: [
          { input: '7', expectedOutput: '0 1 1 2 3 5 8', isHidden: false },
          { input: '1', expectedOutput: '0', isHidden: false },
          { input: '2', expectedOutput: '0 1', isHidden: true }
        ],
        hints: ['In each iteration, record `a`, then update `a, b = b, a + b`.'],
        xpReward: 25
      },
      {
        title: 'Program: Prime Number Checker',
        description: 'Read an integer `n` and print `Prime` if it is a prime number, otherwise print `Not Prime` (note: numbers `<= 1` are `Not Prime`).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Optimize divisor testing with `break` and loop-`else`.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
if n <= 1:
    print("Not Prime")
else:
    for d in range(2, int(n ** 0.5) + 1):
        if n % d == 0:
            print("Not Prime")
            break
    else:
        print("Prime")`,
        testCases: [
          { input: '29', expectedOutput: 'Prime', isHidden: false },
          { input: '1', expectedOutput: 'Not Prime', isHidden: false },
          { input: '2', expectedOutput: 'Prime', isHidden: false },
          { input: '49', expectedOutput: 'Not Prime', isHidden: true }
        ],
        hints: ['Check `n <= 1` first, then test divisors from `2` to `int(n ** 0.5)`.'],
        xpReward: 25
      },
      {
        title: 'Program: Armstrong Number Checker',
        description: 'A non-negative integer with `k` digits is an **Armstrong number** if the sum of each digit raised to the `k`-th power equals the number itself (e.g., `153 = 1^3 + 5^3 + 3^3`, `9474 = 9^4 + 4^4 + 7^4 + 4^4`).\n\nRead `n` and print `Armstrong` or `Not Armstrong`.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine digit counting, digit extraction, and power summation in a while loop.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
k = len(str(n))
temp = n
total = 0
while temp > 0:
    d = temp % 10
    total += d ** k
    temp //= 10
print("Armstrong" if total == n else "Not Armstrong")`,
        testCases: [
          { input: '153', expectedOutput: 'Armstrong', isHidden: false },
          { input: '9474', expectedOutput: 'Armstrong', isHidden: false },
          { input: '123', expectedOutput: 'Not Armstrong', isHidden: false },
          { input: '0', expectedOutput: 'Armstrong', isHidden: true }
        ],
        hints: ['Compute digit count `k = len(str(n))` and preserve `n` before looping with `temp`.'],
        xpReward: 25
      },
      {
        title: 'Program: Reverse a Number & Palindrome Check',
        description: 'Read a non-negative integer `n`. Reverse its digits mathematically using a `while` loop (`rev`), then print two lines:\n- `Reverse: <rev>`\n- `Palindrome` (if `rev == n`) or `Not Palindrome`',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Peel digits cleanly while preserving original value for palindrome comparison.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
orig = n
rev = 0
while n > 0:
    rev = rev * 10 + (n % 10)
    n //= 10
print(f"Reverse: {rev}")
print("Palindrome" if rev == orig else "Not Palindrome")`,
        testCases: [
          { input: '12321', expectedOutput: 'Reverse: 12321\nPalindrome', isHidden: false },
          { input: '1234', expectedOutput: 'Reverse: 4321\nNot Palindrome', isHidden: false },
          { input: '0', expectedOutput: 'Reverse: 0\nPalindrome', isHidden: true }
        ],
        hints: ['Save `orig = n` BEFORE modifying `n` inside `while n > 0:`!'],
        xpReward: 25
      },
      {
        title: 'Program: Sum of Digits & Digit Count',
        description: 'Read a non-negative integer `n`. Using a loop (handling `0` gracefully so `0` has `1` digit and sum `0`), print:\n- `Digits: <count>`\n- `Sum: <sum_of_digits>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Handle boundary `n = 0` accurately during digit counting and summation.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
if n == 0:
    print("Digits: 1")
    print("Sum: 0")
else:
    cnt = 0
    total = 0
    while n > 0:
        total += n % 10
        cnt += 1
        n //= 10
    print(f"Digits: {cnt}")
    print(f"Sum: {total}")`,
        testCases: [
          { input: '54321', expectedOutput: 'Digits: 5\nSum: 15', isHidden: false },
          { input: '0', expectedOutput: 'Digits: 1\nSum: 0', isHidden: false },
          { input: '9009', expectedOutput: 'Digits: 4\nSum: 18', isHidden: true }
        ],
        hints: ['Special-case `n == 0` so it reports 1 digit instead of 0 digits!'],
        xpReward: 25
      },
      {
        title: 'Program: Number Triangle Pattern Generator',
        description: 'Read an integer `n` (`n >= 1`) and use nested `for` loops to print an increasing number triangle of `n` rows where row `r` contains `1` through `r` separated by single spaces (no trailing space on a line):\nFor `n = 4`:\n```\n1\n1 2\n1 2 3\n1 2 3 4\n```',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Control nested row-column loop indices and inline spacing.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
for r in range(1, n + 1):
    row_nums = []
    for c in range(1, r + 1):
        row_nums.append(str(c))
    print(" ".join(row_nums))`,
        testCases: [
          { input: '4', expectedOutput: '1\n1 2\n1 2 3\n1 2 3 4', isHidden: false },
          { input: '1', expectedOutput: '1', isHidden: false },
          { input: '5', expectedOutput: '1\n1 2\n1 2 3\n1 2 3 4\n1 2 3 4 5', isHidden: true }
        ],
        hints: ['Build each row list `row_nums` with the inner loop and print `" ".join(row_nums)`.'],
        xpReward: 25
      },
      {
        title: 'Program: Star Triangle Pattern Generator',
        description: 'Read an integer `n` (`n >= 1`) and print a right-angled star pattern of `n` rows where row `r` has `r` stars separated by single spaces (e.g. for `n = 3`:\n`*\n* *\n* * *`)',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Generate nested-loop star grids cleanly without trailing whitespace.',
        starterCode: `n = int(input())
`,
        solutionCode: `n = int(input())
for r in range(1, n + 1):
    stars = []
    for _ in range(r):
        stars.append("*")
    print(" ".join(stars))`,
        testCases: [
          { input: '3', expectedOutput: '*\n* *\n* * *', isHidden: false },
          { input: '1', expectedOutput: '*', isHidden: false },
          { input: '5', expectedOutput: '*\n* *\n* * *\n* * * *\n* * * * *', isHidden: true }
        ],
        hints: ['`" ".join(["*"] * r)` or an inner loop appending `"*"` produces exact spacing with no trailing space.'],
        xpReward: 20
      },
      {
        title: 'Program: Mathematical Exponential Series Sum',
        description: 'Compute the sum of the mathematical series up to term `n`:\n\n`S = 1 + x/1! + x^2/2! + x^3/3! + ... + x^n/n!`\n\nRead float `x` on line 1 and non-negative integer `n` on line 2. Print `Series Sum: <S rounded to 2 decimals>`.',
        difficulty: 'advanced',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Maintain incremental term state across series iterations cleanly.',
        starterCode: `x = float(input())
n = int(input())
`,
        solutionCode: `x = float(input())
n = int(input())
total = 1.0
term = 1.0
for i in range(1, n + 1):
    term = term * (x / i)
    total += term
print(f"Series Sum: {total:.2f}")`,
        testCases: [
          { input: '1\n3', expectedOutput: 'Series Sum: 2.67', isHidden: false },
          { input: '2\n4', expectedOutput: 'Series Sum: 7.00', isHidden: false },
          { input: '5\n0', expectedOutput: 'Series Sum: 1.00', isHidden: true }
        ],
        hints: ['Notice each term builds from the previous one: `term_i = term_{i-1} * (x / i)`!'],
        xpReward: 35
      }
    ]
  },

  // =========================================================================
  // UNIT 10: STRINGS
  // =========================================================================
  {
    unitNumber: 10,
    title: 'Strings',
    expectedHours: 5.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master Python strings from creation, positive/negative indexing, slicing, traversal, concatenation, repetition, membership, lexicographical comparison, and immutability—to all 24 prescribed functions/methods (len, capitalize, title, lower, upper, count, find, index, endswith, startswith, isalnum, isalpha, isdigit, islower, isupper, isspace, lstrip, rstrip, strip, replace, join, partition, split) and core string programs.',
      content: `# Unit 10: Strings

A **string (\`str\`)** is an **ordered, immutable sequence of Unicode characters** enclosed in \`'single'\`, \`"double"\`, or \`'''triple'''\` quotes.

---

## 1. Indexing (Positive & Negative) & Slicing
\`\`\`text
Char:       P    y    t    h    o    n
+Index:     0    1    2    3    4    5
-Index:    -6   -5   -4   -3   -2   -1
\`\`\`
- **Slicing:** \`s[start : stop : step]\` extracts characters from \`start\` up to \`stop - 1\`.
  - \`s[:4]\` -> \`"Pyth"\` | \`s[2:]\` -> \`"thon"\` | \`s[::-1]\` -> \`"nohtyP"\` (full reverse)
  - Out-of-range slice indices never crash (\`s[2:99] -> "thon"\`), whereas out-of-range indexing (\`s[99]\`) raises \`IndexError\`.

---

## 2. Traversal, Operations, Comparison & Immutability
- **Traversal:** \`for ch in s:\` (by char) or \`for i in range(len(s)):\` (by index)
- **Concatenation (\`+\`):** \`"Py" + "3"\` -> \`"Py3"\`
- **Repetition (\`*\`):** \`"Ha" * 3\` -> \`"HaHaHa"\`
- **Membership (\`in\`, \`not in\`):** \`"tho" in "Python"\` -> \`True\`
- **Comparison (\`<\`, \`==\`, \`>\`):** Lexicographical **ASCII / Unicode order** (\`'A'\` is \`65\`, \`'a'\` is \`97\`, \`'0'\` is \`48\`, so \`"Zebra" < "apple"\` is \`True\`!).
- **Immutability:** Characters cannot be altered in place (\`s[0] = "J"\` raises \`TypeError\`); every string method returns a **new string**.

---

## 3. All 24 Prescribed String Functions & Methods

### A. Length & Case Conversion
| Call | Behavior | Example (\`s = "hello WORLD"\`) |
|---|---|---|
| \`len(s)\` | Character count | \`11\` |
| \`s.capitalize()\` | First char Upper, rest Lower | \`"Hello world"\` |
| \`s.title()\` | First letter of every word Upper, rest Lower | \`"Hello World"\` |
| \`s.lower()\` | All lowercase | \`"hello world"\` |
| \`s.upper()\` | All uppercase | \`"HELLO WORLD"\` |

### B. Searching, Counting & Boundary Checks
| Call | Behavior & Edge Trap | Example (\`s = "banana"\`) |
|---|---|---|
| \`s.count(sub[, start, end])\` | Non-overlapping occurrences of \`sub\` | \`"banana".count("na") -> 2\` |
| \`s.find(sub[, start, end])\` | Lowest index of \`sub\`, or **\`-1\`** if missing | \`"banana".find("z") -> -1\` |
| \`s.index(sub[, start, end])\` | Same as \`find()\`, but **raises \`ValueError\`** if missing! | \`"banana".index("a") -> 1\` |
| \`s.startswith(prefix)\` | \`True\` if starts with \`prefix\` | \`"python.py".startswith("py") -> True\` |
| \`s.endswith(suffix)\` | \`True\` if ends with \`suffix\` | \`"python.py".endswith(".py") -> True\` |

### C. Character Inspection Predicates (Return \`bool\`; \`False\` on empty \`""\`)
| Method | True When Non-Empty And... | Trap to Watch |
|---|---|---|
| \`s.isalnum()\` | Only letters and/or digits | Spaces/punctuation make it \`False\` |
| \`s.isalpha()\` | Only alphabetic letters | Spaces/digits make it \`False\` |
| \`s.isdigit()\` | Only digit characters | Minus \`-\` or decimal \`.\` make it \`False\` |
| \`s.islower()\` | Has cased chars and ALL cased chars are lowercase | \`"a1".islower() -> True\`, \`"123".islower() -> False\` |
| \`s.isupper()\` | Has cased chars and ALL cased chars are uppercase | \`"A1!".isupper() -> True\` |
| \`s.isspace()\` | Only whitespace (\`' '\`, \`'\\t'\`, \`'\\n'\`) | Empty string \`""\` -> \`False\` |

### D. Trimming, Replacing, Splitting & Joining
| Method | Behavior & Return Type | Example |
|---|---|---|
| \`s.lstrip([chars])\` | Strips leading whitespace (or set of chars) -> \`str\` | \`"  hi  ".lstrip() -> "hi  "\` |
| \`s.rstrip([chars])\` | Strips trailing whitespace (or chars) -> \`str\` | \`"  hi  ".rstrip() -> "  hi"\` |
| \`s.strip([chars])\` | Strips both ends (not middle!) -> \`str\` | \`"xxhixx".strip("x") -> "hi"\` |
| \`s.replace(old, new[, count])\` | Replaces all (or \`count\`) occurrences -> \`str\` | \`"aa".replace("a", "b") -> "bb"\` |
| \`sep.join(iterable)\` | Joins **string** elements into one \`str\` | \`"-".join(["a","b"]) -> "a-b"\` |
| \`s.partition(sep)\` | Splits on **FIRST** \`sep\` into a **3-tuple** \`(before, sep, after)\`! | \`"a-b-c".partition("-") -> ('a', '-', 'b-c')\` |
| \`s.split([sep, maxsplit])\` | Splits into a **list** of substrings | \`"a  b\\tc".split() -> ['a','b','c']\` |`,
      keyConcepts: [
        { title: 'find() vs index() Trap', explanation: 'Both locate the lowest matching substring index, except find() returns -1 when absent while index() crashes with ValueError.', codeExample: 's = "code"\nprint(s.find("x"))   # -1\n# s.index("x")       # ValueError!' },
        { title: 'partition() vs split()', explanation: 'split() returns a variable-length list removing the separator; partition(sep) ALWAYS returns a 3-element tuple keeping sep in the middle.', codeExample: '"x=y=z".partition("=")  # (\'x\', \'=\', \'y=z\')\n"x=y=z".split("=")      # [\'x\', \'y\', \'z\']' },
        { title: 'strip(chars) Works on Ends Only', explanation: 'lstrip/rstrip/strip trim matching characters ONLY from left/right boundaries until a non-matching char stops trimming.', codeExample: '"xyxhiyx".strip("xy")   # "hi"' }
      ],
      steps: [
        { num: 1, title: 'Index & Slice Precisely', badge: 'Access', desc: 'Use negative indices (-1 is last char) and [::-1] for non-mutating reversals.', snippet: 's[-1], s[1:4], s[::-1]' },
        { num: 2, title: 'Preserve Immutable Values', badge: 'Update', desc: 'Assign method return values back to variables because strings never change in place.', snippet: 's = s.strip().replace(" ", "_")' },
        { num: 3, title: 'Inspect with Boolean Checks', badge: 'Validate', desc: 'Combine isalpha(), isdigit(), islower(), isupper(), startswith(), and endswith().', snippet: 'if ch.isupper(): upper += 1' },
        { num: 4, title: 'Tokenize & Reassemble', badge: 'Transform', desc: 'Split sentences into word lists with split(), transform, and recombine via join().', snippet: '"-".join(text.split())' }
      ],
      syntaxAnatomy: [
        { token: 's[a:b:c]', role: 'Slice from a to b-1 stepping c' },
        { token: 's.find(sub)', role: 'Index or -1 if missing' },
        { token: 's.partition(d)', role: 'Always 3-tuple (pre, d, post)' },
        { token: 's.split()', role: 'Whitespace tokens list' },
        { token: 'sep.join(lst)', role: 'Joins list of strings' }
      ],
      conceptMindMap: {
        icon: '🔤',
        label: 'Python Strings',
        branches: [
          { title: '1. Core Mechanics', nodes: ['Immutable Unicode str', '+ concat, * repeat, in/not in', 'ASCII Comparison ("A"<"a")'] },
          { title: '2. Index & Slice', nodes: ['0..n-1 and -n..-1 indexing', 's[start:stop:step] slicing', 'Reverse slice s[::-1]'] },
          { title: '3. Inspection & Search', nodes: ['len, count, find vs index', 'startswith, endswith', 'is* predicates (alpha/digit/etc.)'] },
          { title: '4. Transform & Split', nodes: ['lower, upper, title, capitalize', 'lstrip, rstrip, strip, replace', 'split, join, partition (3-tuple)'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Calling `s.upper()` without assignment, or passing non-strings to `join()`',
        wrongCode: 's = "hello"\ns.upper()\nprint(s)            # Still "hello"!\n# ",".join([1, 2])  -> TypeError!',
        whyFails: 'Strings are immutable so `s.upper()` creates a discarded string unless saved, and `str.join()` requires every item to be `str`.',
        rightTitle: 'Rebind string method results & ensure string items for join()',
        rightCode: 's = "hello".upper()  # "HELLO"\n",".join(["1", "2"]) # "1,2"',
        whyWorks: 'Assigning `s = s.upper()` captures the transformed string, and stringified elements join without error.'
      }],
      tips: [
        '`"banana".count("na")` vs `"aaa".count("aa")`: `count()` counts NON-overlapping matches, so `"aaa".count("aa")` is `1`, NOT `2`!',
        '`title()` capitalizes after ANY non-letter (`"they\'re".title()` becomes `"They\'Re"`), whereas `capitalize()` capitalizes ONLY character 0.',
        'If separator is missing, `"abc".partition(":")` returns `("abc", "", "")`—still a 3-tuple!'
      ],
      miniCheckpoints: [
        {
          id: 'u10_cp1',
          question: 'What does `"a-b-c".partition("-")` vs `"a-b-c".split("-")` return?',
          options: ["Both return ['a', 'b', 'c']", "('a', '-', 'b-c') and ['a', 'b', 'c']", "('a-b', '-', 'c') and ['a', '-', 'b', '-', 'c']", "['a', '-', 'b-c'] and ('a', 'b', 'c')"],
          correctOption: 1,
          explanation: '`partition` splits only on the FIRST occurrence returning a 3-tuple including the separator; `split` splits all occurrences returning a list.'
        },
        {
          id: 'u10_cp2',
          question: 'Why does `"12a".isupper()` return `False` while `"A12".isupper()` returns `True`?',
          options: ['isupper() fails on digits', 'isupper() checks that at least one cased char exists and ALL cased chars present are uppercase', '12 is smaller than a', 'String methods only check index 0'],
          correctOption: 1,
          explanation: '`isupper()` ignores non-cased digits/symbols as long as at least one cased letter exists and all cased letters are uppercase.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Index & Negative Slice', 'Dual-direction addressing', '🎯', 'Forward indices start at 0; backward indices start at -1 from the end.', 's = "PYTHON"\ns[-1], s[1:4], s[::-1]', 'Slices', '"N" | "YTH" | "NOHTYP"'),
        makeCardStage('Stage 2: Methods Return New str', 'Immutable transformations', '✨', 'Trim, case-convert, search, and replace return fresh strings without mutating s.', 's = "  pyLab  "\ns.strip().title()', 'Result', '"Pylab"'),
        makeCardStage('Stage 3: split, partition & join', 'Convert str <-> list <-> 3-tuple', '🔀', 'Tokenize text to list with split(), keep 3-tuple with partition(), rejoin via join().', '"-".join("a  b".split())', 'Result', '"a-b"')
      ]
    }),
    exercises: [
      {
        title: 'String Methods: `find`, `index`, `partition`, `title`, & `strip`',
        description: 'Predict outputs and exception traps across prescribed string methods.',
        difficulty: 'intermediate',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Distinguish `find()`, `partition()`, `strip()`, `capitalize()`, and `title()`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What is printed by executing the code snippet below?',
          codeSnippet: `s = "xxhello worldyy"\nprint(s.strip("xy").capitalize(), " | ", "py:3:12".partition(":"))`,
          options: [
            "Hello World | ['py', '3', '12']",
            "Hello world  |  ('py', ':', '3:12')",
            "Hello world | ('py', ':', '3:12')",
            "xxhello worldyy | ('py', '3', '12')"
          ],
          correctOption: 1,
          explanation: '`s.strip("xy")` trims leading `"x"` and trailing `"y"` -> `"hello world"`. `.capitalize()` makes only first character uppercase -> `"Hello world"`. Notice `print(..., " | ", ...)` prints `Hello world  |  ` (default `sep=" "` around `" | "`), and `partition(":")` returns `(\'py\', \':\', \'3:12\')`!'
        },
        hints: ['Check how `capitalize()` differs from `title()`, and watch comma spacing in `print()`.'],
        xpReward: 20
      },
      {
        title: 'String Methods Cloze: `startswith`, `replace`, `split` & `join`',
        description: 'Fill the missing prescribed string methods to normalize, check prefix, split into tokens, and rejoin with underscores.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Combine `strip`, `lower`, `startswith`, `split`, and `join`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `raw = "   PY_Report Final  "
clean = raw.__BLANK_1__().lower()
has_prefix = clean.__BLANK_2__("py_")
tokens = clean.split()
slug = "_".__BLANK_3__(tokens)
print(has_prefix, slug)`,
          blanks: [
            { id: 1, expected: ['strip'], hint: 'Remove leading and trailing spaces' },
            { id: 2, expected: ['startswith'], hint: 'Check prefix "py_"' },
            { id: 3, expected: ['join'], hint: 'Join list tokens using "_"' }
          ],
          explanation: '`strip()` trims edges, `startswith("py_")` checks prefix, and `"_".join(tokens)` concatenates list elements with underscores.'
        },
        hints: ['Look at method order: clean spaces -> test prefix -> join words.'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: String Traversal, `isupper`, `isdigit` & Slicing',
        description: 'Trace `i`, `ch`, `letters`, and `digits` through **4** characters of the traversal loop below (`range(len(s))` on `s = "A9b2"`).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace character-by-character traversal with `isalpha()` and `isdigit()`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `s = "A9b2"
letters = ""
digits = 0
for i in range(len(s)):
    ch = s[i]
    if ch.isalpha(): letters += ch.lower()
    elif ch.isdigit(): digits += int(ch)`,
          tableHeaders: ['i', 'ch', 'letters', 'digits'],
          expectedRows: [
            ['0', 'A', 'a', '0'],
            ['1', '9', 'a', '9'],
            ['2', 'b', 'ab', '9'],
            ['3', '2', 'ab', '11']
          ],
          explanation: 'Index 0 ("A") appends lowercase "a"; index 1 ("9") adds 9 -> 9; index 2 ("b") appends "b" -> "ab"; index 3 ("2") adds 2 -> 11.'
        },
        hints: ['Fill 4 rows (`i = 0, 1, 2, 3`), keeping `letters` plain characters like `a`, `ab`.'],
        xpReward: 25
      },
      {
        title: 'Program: Reverse a String & Palindrome Check',
        description: 'Read a string `s`. Print its reversed string on Line 1 (`Reversed: <rev>`). On Line 2, check if `s` (case-insensitive, comparing `s.lower()`) reads the same forwards and backwards, printing `Palindrome` or `Not Palindrome`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Reverse strings via slicing/traversal and compare case-insensitive equality.',
        starterCode: `s = input()
`,
        solutionCode: `s = input()
rev = s[::-1]
print(f"Reversed: {rev}")
print("Palindrome" if s.lower() == rev.lower() else "Not Palindrome")`,
        testCases: [
          { input: 'Madam', expectedOutput: 'Reversed: madaM\nPalindrome', isHidden: false },
          { input: 'Python', expectedOutput: 'Reversed: nohtyP\nNot Palindrome', isHidden: false },
          { input: 'Level', expectedOutput: 'Reversed: leveL\nPalindrome', isHidden: true }
        ],
        hints: ['Use `s[::-1]` to reverse and compare `.lower()` versions for palindrome check.'],
        xpReward: 20
      },
      {
        title: 'Program: Count Vowels and Consonants',
        description: 'Read a string `s`. Count how many alphabetic characters are **vowels** (`aeiouAEIOU`) vs **consonants** (ignore spaces, digits, and punctuation!). Print:\n`Vowels: <v> | Consonants: <c>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Filter alphabetic characters using `.isalpha()` before classifying vowels and consonants.',
        starterCode: `s = input()
`,
        solutionCode: `s = input()
vowels = 0
consonants = 0
for ch in s:
    if ch.isalpha():
        if ch in "aeiouAEIOU":
            vowels += 1
        else:
            consonants += 1
print(f"Vowels: {vowels} | Consonants: {consonants}")`,
        testCases: [
          { input: 'Hello World 123!', expectedOutput: 'Vowels: 3 | Consonants: 7', isHidden: false },
          { input: 'AEIOU', expectedOutput: 'Vowels: 5 | Consonants: 0', isHidden: false },
          { input: '999...', expectedOutput: 'Vowels: 0 | Consonants: 0', isHidden: true }
        ],
        hints: ['Remember to guard with `if ch.isalpha():` so digits and spaces are NOT counted as consonants!'],
        xpReward: 25
      },
      {
        title: 'Program: Count Words, Uppercase & Lowercase Letters',
        description: 'Read a line of text `s`. Using string methods (`split()`, `isupper()`, `islower()`), print:\n`Words: <word_count>`\n`Upper: <upper_count> | Lower: <lower_count>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine `split()` word counting with `.isupper()` and `.islower()`.',
        starterCode: `s = input()
`,
        solutionCode: `s = input()
words = len(s.split())
up = sum(1 for ch in s if ch.isupper())
lo = sum(1 for ch in s if ch.islower())
print(f"Words: {words}")
print(f"Upper: {up} | Lower: {lo}")`,
        testCases: [
          { input: 'Python  3 Is Fun!', expectedOutput: 'Words: 4\nUpper: 3 | Lower: 8', isHidden: false },
          { input: '   ', expectedOutput: 'Words: 0\nUpper: 0 | Lower: 0', isHidden: false },
          { input: 'ABC xyz', expectedOutput: 'Words: 2\nUpper: 3 | Lower: 3', isHidden: true }
        ],
        hints: ['Calling `s.split()` with NO arguments collapses multiple consecutive spaces automatically (`"   ".split() == []`).'],
        xpReward: 25
      },
      {
        title: 'Program: Character Frequency & Word Frequency Analyzer',
        description: 'Read a string line `s`.\n1. Compute the **character frequency** of each non-space character in order of first appearance (case-sensitive).\n2. Compute the **word frequency** of each word (`s.split()`) in order of first appearance.\n\nPrint two lines:\n`Chars: <c1>:<n1> <c2>:<n2> ...`\n`Words: <w1>:<n1> <w2>:<n2> ...`',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Compute ordered character and word frequencies using string traversal and `split()`.',
        starterCode: `s = input()
`,
        solutionCode: `s = input()
char_freq = {}
for ch in s:
    if not ch.isspace():
        char_freq[ch] = char_freq.get(ch, 0) + 1

word_freq = {}
for w in s.split():
    word_freq[w] = word_freq.get(w, 0) + 1

print("Chars: " + " ".join(f"{k}:{v}" for k, v in char_freq.items()))
print("Words: " + " ".join(f"{k}:{v}" for k, v in word_freq.items()))`,
        testCases: [
          { input: 'go go py', expectedOutput: 'Chars: g:2 o:2 p:1 y:1\nWords: go:2 py:1', isHidden: false },
          { input: 'aab a', expectedOutput: 'Chars: a:3 b:1\nWords: aab:1 a:1', isHidden: true }
        ],
        hints: ['Filter spaces with `not ch.isspace()`, track order in dicts (Python preserves insertion order!).'],
        xpReward: 30
      },
      {
        title: 'Program: Remove Spaces, Find Substring & Count Character Occurrences',
        description: 'Read three lines:\n1. A sentence `text`\n2. A substring `sub`\n3. A single target character `ch`\n\nPrint:\n- `NoSpaces: <text with all spaces removed>`\n- `SubIndex: <first index of sub in text via find(), or -1>`\n- `CharCount: <number of times ch appears in text>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Apply `replace()`, `find()`, and `count()` string methods accurately.',
        starterCode: `text = input()
sub = input()
ch = input()
`,
        solutionCode: `text = input()
sub = input()
ch = input()

print(f"NoSpaces: {text.replace(' ', '')}")
print(f"SubIndex: {text.find(sub)}")
print(f"CharCount: {text.count(ch)}")`,
        testCases: [
          { input: 'data science lab\nscience\na', expectedOutput: 'NoSpaces: datasciencelab\nSubIndex: 5\nCharCount: 3', isHidden: false },
          { input: 'hello world\npython\nz', expectedOutput: 'NoSpaces: helloworld\nSubIndex: -1\nCharCount: 0', isHidden: false },
          { input: 'a b c a\nb c\na', expectedOutput: 'NoSpaces: abca\nSubIndex: 2\nCharCount: 2', isHidden: true }
        ],
        hints: ['Use `text.replace(" ", "")`, `text.find(sub)`, and `text.count(ch)`.'],
        xpReward: 25
      }
    ]
  }
];

module.exports = { unitsPart2 };
