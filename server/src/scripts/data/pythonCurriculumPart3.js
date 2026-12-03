// Part 3 of Foundational Python Curriculum: Units 11, 12, 13, and 14
// Covers Lists (15 methods + 10 programs), Tuples (8 methods + 6 programs),
// Dictionaries (17 methods/del + 7 programs), and Python Modules (math, random, statistics).

const { buildTheoryJson, makeCardStage } = require('./pythonCurriculumPart1');

const unitsPart3 = [
  // =========================================================================
  // UNIT 11: LISTS
  // =========================================================================
  {
    unitNumber: 11,
    title: 'Lists',
    expectedHours: 5.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master Python lists—ordered, mutable, heterogeneous collections—covering indexing, negative indexing, slicing, traversal, mutability, concatenation, repetition, membership, nested 2D lists, all 15 prescribed functions/methods (len, list, append, extend, insert, count, index, remove, pop, reverse, sort, sorted, min, max, sum), and classic list algorithms.',
      content: `# Unit 11: Lists

A **list** is an **ordered, mutable sequence** enclosed in square brackets \`[ ]\`, capable of holding heterogeneous elements (ints, strings, floats, even nested lists).

---

## 1. Creation, Indexing, Slicing & Operations
\`\`\`python
nums = [10, 20, 30, 40, 50]
empty = []
from_str = list("ABC")      # ['A', 'B', 'C']
\`\`\`
- **Positive & Negative Indexing:** \`nums[0] == 10\`, \`nums[-1] == 50\`
- **Slicing:** \`nums[1:4] -> [20, 30, 40]\`, \`nums[::-1] -> [50, 40, 30, 20, 10]\`
- **Traversal:** \`for item in nums:\` or \`for i in range(len(nums)):\`
- **Concatenation (\`+\`):** \`[1, 2] + [3, 4] -> [1, 2, 3, 4]\`
- **Repetition (\`*\`):** \`[0] * 4 -> [0, 0, 0, 0]\`
- **Membership (\`in\`, \`not in\`):** \`30 in nums -> True\`
- **Nested Lists (2D Grid):** \`mat = [[1, 2], [3, 4]]\`, \`mat[1][0] == 3\`

---

## 2. Mutability & Aliasing Warning!
Lists modify **in place**. Assigning \`b = a\` does **NOT** create a copy—it creates an **alias** pointing to the exact same list in memory!
\`\`\`python
a = [1, 2, 3]
b = a          # Alias! Mutating b also changes a!
c = a.copy()   # Shallow copy (or a[:]) -> independent list object
\`\`\`

---

## 3. All 15 Prescribed List Functions & Methods

| Call | Behavior & Mutating vs Returning | Trap / Key Detail |
|---|---|---|
| \`len(L)\` | Number of elements | Top-level elements only in nested lists |
| \`list(seq)\` | Converts iterable (\`str\`, \`tuple\`, \`range\`) to new \`list\` | \`list("hi") -> ['h', 'i']\` |
| \`L.append(x)\` | Adds **1** object \`x\` as single element at end | Returns \`None\`; \`L.append([3,4])\` creates nested list! |
| \`L.extend(iter)\` | Unpacks and appends **every item** from \`iter\` at end | Returns \`None\`; \`L.extend([3,4])\` flattens items |
| \`L.insert(i, x)\` | Inserts \`x\` before index \`i\` | Clamps out-of-range \`i\` safely without error |
| \`L.count(x)\` | Returns number of occurrences of \`x\` | Returns \`0\` if absent |
| \`L.index(x)\` | Returns first index of \`x\` | **Raises \`ValueError\`** if \`x\` not found |
| \`L.remove(x)\` | Deletes **first occurrence** of value \`x\` | Returns \`None\`; **raises \`ValueError\`** if absent |
| \`L.pop([i])\` | Removes AND **returns** element at \`i\` (default last \`-1\`) | Raises \`IndexError\` on empty list |
| \`L.reverse()\` | Reverses \`L\` **in place** | Returns \`None\`! |
| \`L.sort(reverse=False)\` | Sorts \`L\` **in place** | Returns \`None\`! Cannot sort mixed \`int\`+\`str\` |
| \`sorted(L, reverse=False)\` | Built-in returning a **NEW** sorted list (does not mutate \`L\`) | Works on any sequence (\`list\`, \`tuple\`, \`str\`) |
| \`min(L)\`, \`max(L)\`, \`sum(L)\` | Minimum, maximum, and numeric sum | Built-in functions returning scalar values |

> **Golden Mutability Rule:** \`append()\`, \`extend()\`, \`insert()\`, \`remove()\`, \`reverse()\`, and \`sort()\` ALL modify the list in place and return **\`None\`**! Writing \`L = L.sort()\` destroys \`L\` with \`None\`!`,
      keyConcepts: [
        { title: 'append() vs extend() vs +', explanation: 'append(obj) adds ONE element (even if it is a list); extend(iterable) unpacks and appends each item from the iterable in place.', codeExample: 'a = [1, 2]; a.append([3, 4])  # [1, 2, [3, 4]]\nb = [1, 2]; b.extend([3, 4])  # [1, 2, 3, 4]' },
        { title: 'sort() vs sorted()', explanation: 'L.sort() mutates L in place and returns None; sorted(L) keeps L untouched and returns a brand-new sorted list.', codeExample: 'L = [3, 1, 2]\nres = sorted(L)   # res=[1,2,3], L=[3,1,2]\n# L = L.sort()    -> L becomes None!' },
        { title: 'Aliasing vs Copying', explanation: 'b = a binds two names to one list object; use a.copy() or list(a) or a[:] to clone independently.', codeExample: 'a = [1, 2]; b = a[:]; b.append(3)  # a stays [1, 2]' }
      ],
      steps: [
        { num: 1, title: 'Build & Traverse Lists', badge: 'Access', desc: 'Use negative indices (-1 last), slices [a:b], and `in` checks.', snippet: 'for idx, val in enumerate(nums): ...' },
        { num: 2, title: 'Mutate Without Reassigning None', badge: 'Methods', desc: 'Call in-place methods standalone (never `L = L.append(...)` or `L = L.sort()`).', snippet: 'nums.append(99)\nnums.sort()' },
        { num: 3, title: 'Choose pop() vs remove() Safely', badge: 'Delete', desc: '`pop(idx)` removes by index and returns the value; `remove(val)` deletes first matching value.', snippet: 'last = stack.pop()\nif 0 in nums: nums.remove(0)' },
        { num: 4, title: 'Process Nested 2D Lists', badge: 'Matrices', desc: 'Iterate row by row (`for row in matrix:`) using `sum(row)` and double indexing.', snippet: 'cell = matrix[row_idx][col_idx]' }
      ],
      syntaxAnatomy: [
        { token: 'L.append(x)', role: 'Adds single item x, returns None' },
        { token: 'L.extend(seq)', role: 'Unpacks iterable items at end' },
        { token: 'L.pop(i)', role: 'Deletes & returns item at index i' },
        { token: 'L.remove(val)', role: 'Deletes 1st matching value' },
        { token: 'sorted(L)', role: 'Returns new sorted list' }
      ],
      conceptMindMap: {
        icon: '📋',
        label: 'Python Lists',
        branches: [
          { title: '1. Creation & Slicing', nodes: ['[ ] literals & list(seq)', 'Positive & negative index', 'Slicing L[a:b:c] & + / *'] },
          { title: '2. Grow & Shrink', nodes: ['append, extend, insert', 'remove(val) vs pop(idx)', 'Aliasing b=a vs a.copy()'] },
          { title: '3. Order & Aggregate', nodes: ['sort() vs sorted()', 'reverse(), count(), index()', 'len(), min(), max(), sum()'] },
          { title: '4. Core Programs', nodes: ['Min/Max/Mean & 2nd Largest', 'Linear search & Deduplication', 'Merge, Even/Odd Split, 2D Nested'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Assigning `L = L.sort()` or removing items while iterating forward',
        wrongCode: 'nums = [3, 1, 2]\nnums = nums.sort()\nprint(nums[0])    # TypeError: NoneType not subscriptable!',
        whyFails: '`list.sort()` and `list.reverse()` return `None`, overwriting `nums` with `None`!',
        rightTitle: 'Call `.sort()` standalone OR assign `sorted(nums)`',
        rightCode: 'nums = [3, 1, 2]\nnums.sort()\n# OR: sorted_nums = sorted(nums)',
        whyWorks: '`nums.sort()` modifies `nums` cleanly in place, while `sorted()` produces a fresh sorted list.'
      }],
      tips: [
        'When removing duplicates while keeping order, build a fresh list (`if x not in seen:`) instead of `L.remove(x)` inside a `for x in L:` loop (mutating a list while looping skips elements!).',
        'Before finding the second-largest element, deduplicate distinct values so inputs like `[10, 10, 8]` return `8` instead of `10`!',
        'Watch out for `[0] * 3` (fine for ints) vs `[[0]*3] * 2` (danger: creates 2 aliases to the SAME inner list row!).'
      ],
      miniCheckpoints: [
        {
          id: 'u11_cp1',
          question: 'What is `a` after executing `a = [1, 2]; b = a; b.append(3); a.extend([4, 5])`?',
          options: ['[1, 2, [4, 5]]', '[1, 2, 3, 4, 5]', '[1, 2, 4, 5]', '[1, 2, 3, [4, 5]]'],
          correctOption: 1,
          explanation: '`b` is an alias for `a`, so `b.append(3)` makes `a == [1, 2, 3]`, then `a.extend([4, 5])` adds 4 and 5 individually.'
        },
        {
          id: 'u11_cp2',
          question: 'What is the output of `nums = [4, 2, 9]; print(nums.sort())`?',
          options: ['[2, 4, 9]', '[9, 4, 2]', 'None', 'TypeError'],
          correctOption: 2,
          explanation: '`list.sort()` sorts in place and returns `None`.'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Reference Aliasing vs Copy', 'Shared object in memory', '🔗', 'Direct assignment b = a shares memory; slicing/copy isolates updates.', 'a = [10, 20]; b = a\nb[0] = 99', 'a & b', 'Both become [99, 20]!'),
        makeCardStage('Stage 2: append() vs extend()', 'Single object vs Iterated items', '➕', 'append adds whole object at tail; extend unpacks elements one by one.', 'L = [1]\nL.append([2,3]) -> nested\nL.extend([2,3]) -> flat', 'Compare Lengths', 'len 2 vs len 3'),
        makeCardStage('Stage 3: Sort, Pop & Aggregations', 'In-place vs New List', '📊', 'sort()/reverse()/pop() mutate L; sorted(), len(), min(), max(), sum() analyze.', 'vals = [5, 1, 9]\nsorted(vals), max(vals)', 'Outputs', '[1, 5, 9] & 9')
      ]
    }),
    exercises: [
      {
        title: 'List Aliasing, `append` vs `extend`, and `sort` vs `sorted`',
        description: 'Analyze mutability, return values, and reference sharing across list methods.',
        difficulty: 'intermediate',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Distinguish `append`, `extend`, `pop`, `remove`, aliasing, and `sort`/`sorted`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What is printed by the following Python snippet?',
          codeSnippet: `a = [10, 20, 30]\nb = a\nb.append([40, 50])\nx = a.pop(1)\nprint(len(a), x, a == b)`,
          options: [
            '4 20 False',
            '3 20 True',
            '4 10 True',
            '3 30 False'
          ],
          correctOption: 1,
          explanation: '`b` aliases `a`. `b.append([40, 50])` increases length to 4 (`[10, 20, 30, [40, 50]]`). Then `a.pop(1)` removes & returns `20`, leaving `a` with length 3, and `a == b` is still `True`!'
        },
        hints: ['Remember `append([40, 50])` adds ONE nested list element, not two!'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: List Mutation Methods (`insert`, `extend`, `remove`, `pop`)',
        description: 'Trace the list `L` state and returned scalar `val` across **4** steps below.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace in-place list operations step by step.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `L = [5, 10]
L.insert(1, 7)      # Step 1
L.extend([10, 2])   # Step 2
L.remove(10)        # Step 3
val = L.pop()       # Step 4`,
          tableHeaders: ['Step', 'L (list string)', 'val'],
          expectedRows: [
            ['1', '[5, 7, 10]', '-'],
            ['2', '[5, 7, 10, 10, 2]', '-'],
            ['3', '[5, 7, 10, 2]', '-'],
            ['4', '[5, 7, 10]', '2']
          ],
          explanation: 'insert(1,7) inserts before index 1; extend([10,2]) appends 10 and 2; remove(10) removes FIRST 10 only; pop() removes & returns last item (2).'
        },
        hints: ['Use `-` for `val` in steps 1–3 before `L.pop()` assigns `val = 2` in step 4.'],
        xpReward: 25
      },
      {
        title: 'Assertion-Reason: `L.sort()` vs `sorted(L)` & Mutable Loops',
        description: 'Evaluate why assigning `L = L.sort()` fails while `sorted(L)` succeeds.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Understand `None` return convention of mutating list methods.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Executing `nums = [3, 1, 2]; nums = nums.sort(); print(nums[0])` raises a `TypeError`.',
          reason: 'The `list.sort()` method sorts elements in place and returns `None`, so reassigning `nums` binds `None` to `nums`.',
          correctOption: 0,
          explanation: 'Both A and R are true, and R explains why indexing `nums[0]` fails with `\'NoneType\' object is not subscriptable`.'
        },
        hints: ['What does `list.sort()` return?'],
        xpReward: 20
      },
      {
        title: 'Program: Find Maximum, Minimum & Calculate Mean of a List',
        description: 'Read space-separated numbers (integers or floats—treat inputs as floats or ints cleanly: space-separated integers `nums = list(map(int, input().split()))`). Print:\n- `Max: <max>`\n- `Min: <min>`\n- `Mean: <mean formatted to 2 decimals>`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Use `max()`, `min()`, `sum()`, `len()`, and `list(map(...))` on lists.',
        starterCode: `nums = list(map(int, input().split()))
`,
        solutionCode: `nums = list(map(int, input().split()))
print(f"Max: {max(nums)}")
print(f"Min: {min(nums)}")
print(f"Mean: {sum(nums) / len(nums):.2f}")`,
        testCases: [
          { input: '12 45 7 89 23', expectedOutput: 'Max: 89\nMin: 7\nMean: 35.20', isHidden: false },
          { input: '-10 0 10 5', expectedOutput: 'Max: 10\nMin: -10\nMean: 1.25', isHidden: false },
          { input: '42', expectedOutput: 'Max: 42\nMin: 42\nMean: 42.00', isHidden: true }
        ],
        hints: ['Use `max(nums)`, `min(nums)`, and `sum(nums) / len(nums)`.'],
        xpReward: 20
      },
      {
        title: 'Program: Linear Search & Element Frequency in a List',
        description: 'Read a line of space-separated integers `nums`, and a target integer `key` on line 2.\nPerform **linear search** by index and count element frequency:\n- Line 1: `FirstIndex: <first index of key, or -1 if not found>`\n- Line 2: `Frequency: <number of occurrences of key>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Implement linear search cleanly and compare against `.count()`/`.index()`.',
        starterCode: `nums = list(map(int, input().split()))
key = int(input())
`,
        solutionCode: `nums = list(map(int, input().split()))
key = int(input())
first_idx = -1
freq = 0
for i in range(len(nums)):
    if nums[i] == key:
        if first_idx == -1:
            first_idx = i
        freq += 1
print(f"FirstIndex: {first_idx}")
print(f"Frequency: {freq}")`,
        testCases: [
          { input: '4 7 2 7 9 7\n7', expectedOutput: 'FirstIndex: 1\nFrequency: 3', isHidden: false },
          { input: '10 20 30\n99', expectedOutput: 'FirstIndex: -1\nFrequency: 0', isHidden: false },
          { input: '5\n5', expectedOutput: 'FirstIndex: 0\nFrequency: 1', isHidden: true }
        ],
        hints: ['Loop with `for i in range(len(nums)):` and record `first_idx` only on the first hit (`first_idx == -1`).'],
        xpReward: 25
      },
      {
        title: 'Program: Sort List, Remove Duplicates & Find Second-Largest Element',
        description: 'Read space-separated integers into a list.\n1. Remove duplicates while preserving first-seen order (`Unique: <space-separated>`)\n2. Sort the original list ascending (`Sorted: <space-separated>`)\n3. Find the **second-largest distinct** integer (`SecondLargest: <val>`, or `None` if fewer than 2 distinct elements exist).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine order-preserving deduplication, `sorted()`, and second-largest tracking.',
        starterCode: `nums = list(map(int, input().split()))
`,
        solutionCode: `nums = list(map(int, input().split()))
unique = []
for x in nums:
    if x not in unique:
        unique.append(x)

sorted_all = sorted(nums)
sorted_unique = sorted(unique)
second = sorted_unique[-2] if len(sorted_unique) >= 2 else "None"

print("Unique: " + " ".join(map(str, unique)))
print("Sorted: " + " ".join(map(str, sorted_all)))
print(f"SecondLargest: {second}")`,
        testCases: [
          { input: '10 50 20 50 30 10', expectedOutput: 'Unique: 10 50 20 30\nSorted: 10 10 20 30 50 50\nSecondLargest: 30', isHidden: false },
          { input: '7 7 7', expectedOutput: 'Unique: 7\nSorted: 7 7 7\nSecondLargest: None', isHidden: false },
          { input: '-5 -1 -10 -2', expectedOutput: 'Unique: -5 -1 -10 -2\nSorted: -10 -5 -2 -1\nSecondLargest: -2', isHidden: true }
        ],
        hints: ['Sorting `unique` makes the second-largest distinct element simply `sorted_unique[-2]`!'],
        xpReward: 30
      },
      {
        title: 'Program: Merge Two Lists & Separate Even / Odd Numbers',
        description: 'Read two lines of space-separated integers `list1` and `list2`.\n1. Merge them (`merged = list1 + list2`)\n2. Separate all even numbers (`Evens: ...`) and odd numbers (`Odds: ...`), preserving merged order (print `Empty` if either group is empty).\n\nPrint:\n- `Merged: <space-separated>`\n- `Evens: <space-separated or Empty>`\n- `Odds: <space-separated or Empty>`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Merge lists using `+` or `extend()`, filter by parity, and format outputs.',
        starterCode: `l1 = list(map(int, input().split()))
l2 = list(map(int, input().split()))
`,
        solutionCode: `l1 = list(map(int, input().split()))
l2 = list(map(int, input().split()))
merged = l1 + l2
evens = [x for x in merged if x % 2 == 0]
odds = [x for x in merged if x % 2 != 0]

print("Merged: " + " ".join(map(str, merged)))
print("Evens: " + (" ".join(map(str, evens)) if evens else "Empty"))
print("Odds: " + (" ".join(map(str, odds)) if odds else "Empty"))`,
        testCases: [
          { input: '1 4 7\n2 5 8', expectedOutput: 'Merged: 1 4 7 2 5 8\nEvens: 4 2 8\nOdds: 1 7 5', isHidden: false },
          { input: '2 4\n6 8', expectedOutput: 'Merged: 2 4 6 8\nEvens: 2 4 6 8\nOdds: Empty', isHidden: false },
          { input: '1 3\n5', expectedOutput: 'Merged: 1 3 5\nEvens: Empty\nOdds: 1 3 5', isHidden: true }
        ],
        hints: ['Use `merged = l1 + l2` and separate items with `x % 2 == 0`.'],
        xpReward: 25
      },
      {
        title: 'Program: Working with Nested Lists (2D Matrix Row Sums)',
        description: 'Read an integer `r` (number of rows), followed by `r` lines of space-separated integers building a 2D nested list `matrix`.\nFor each row `0..r-1`, print `Row <idx> Sum: <sum(row)>`, and finally print `Total Sum: <grand_total>`.',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Build and traverse nested 2D lists cleanly.',
        starterCode: `r = int(input())
matrix = []
# Read r rows into matrix, compute row sums and grand total
`,
        solutionCode: `r = int(input())
matrix = []
for _ in range(r):
    matrix.append(list(map(int, input().split())))

grand = 0
for idx in range(len(matrix)):
    row_s = sum(matrix[idx])
    grand += row_s
    print(f"Row {idx} Sum: {row_s}")
print(f"Total Sum: {grand}")`,
        testCases: [
          { input: '3\n1 2 3\n4 5 6\n7 8 9', expectedOutput: 'Row 0 Sum: 6\nRow 1 Sum: 15\nRow 2 Sum: 24\nTotal Sum: 45', isHidden: false },
          { input: '2\n10 -2\n5 5', expectedOutput: 'Row 0 Sum: 8\nRow 1 Sum: 10\nTotal Sum: 18', isHidden: true }
        ],
        hints: ['Append each parsed row list into `matrix`, then iterate `for idx in range(len(matrix)):`.'],
        xpReward: 30
      }
    ]
  },

  // =========================================================================
  // UNIT 12: TUPLES
  // =========================================================================
  {
    unitNumber: 12,
    title: 'Tuples',
    expectedHours: 3.5,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master immutable tuples in Python—creation, trailing-comma single-element tuples, indexing, slicing, traversal, immutability (including nested mutable containers inside tuples), concatenation, repetition, membership, tuple packing/unpacking assignment, nested tuples, and all 8 prescribed functions/methods (len, tuple, count, index, sorted, min, max, sum).',
      content: `# Unit 12: Tuples

A **tuple** is an **ordered, immutable sequence** enclosed in parentheses \`( )\`. Because tuples cannot change size or rebind elements, they use less memory, run slightly faster, and can even act as dictionary keys (if all nested items are immutable)!

---

## 1. Creation & The Single-Element Tuple Trap!
\`\`\`python
t1 = (10, 20, 30)
t2 = 1, 2, 3         # Tuple packing (parentheses optional!)
empty = ()
not_a_tuple = (5)    # Type is <class 'int'>! NO comma!
one_tuple = (5,)     # Type is <class 'tuple'>! Trailing comma REQUIRED!
from_lst = tuple([1, 2, 3])
\`\`\`

---

## 2. Indexing, Slicing, Traversal & Operations
Identical non-mutating behavior to lists/strings:
- **Indexing:** \`t[0]\`, \`t[-1]\`
- **Slicing:** \`t[1:3]\`, \`t[::-1]\` (always returns a **new tuple**)
- **Traversal:** \`for item in t:\` or \`for i in range(len(t)):\`
- **Concatenation (\`+\`):** \`(1, 2) + (3, 4) -> (1, 2, 3, 4)\` (Watch: \`t + (5)\` fails with \`TypeError\`; use \`t + (5,)\`!)
- **Repetition (\`*\`):** \`(7,) * 3 -> (7, 7, 7)\`
- **Membership (\`in\`, \`not in\`):** \`20 in t1 -> True\`

---

## 3. Immutability & Nested Mutable Objects
Tuples **do not** support item reassignment (\`t[0] = 99\` -> \`TypeError\`), nor \`.append()\`, \`.remove()\`, \`.sort()\`, or \`.reverse()\`.
- **Subtle Edge Case:** If a tuple holds a **mutable object** like a list—\`t = ([1, 2], 3)\`—you still cannot write \`t[0] = [9]\`, **HOWEVER** you CAN mutate the inner list via \`t[0].append(4)\` because the tuple's reference slot still points to the exact same list!

---

## 4. Tuple Assignment (Packing & Unpacking) & Nested Tuples
\`\`\`python
# Tuple packing -> unpacking
record = ("Ananya", 95, "A")
name, marks, grade = record   # Exact count match required!
x, y = y, x                   # Clean swap via implicit tuple packing/unpacking

# Nested tuples
students = (("Riya", 88), ("Kabir", 94), ("Dev", 81))
print(students[1][0])         # "Kabir"
\`\`\`

---

## 5. All 8 Prescribed Tuple Functions & Methods

| Call | Return Type & Behavior | Key Exam Trap |
|---|---|---|
| \`len(t)\` | \`int\` count of top-level elements | \`len(((1, 2), 3)) == 2\` |
| \`tuple(seq)\` | New \`tuple\` from iterable (\`list\`, \`str\`, \`range\`, \`dict\` keys) | \`tuple("AB") -> ('A', 'B')\` |
| \`t.count(x)\` | \`int\` occurrences of \`x\` in \`t\` | Returns \`0\` if missing |
| \`t.index(x)\` | First index of \`x\` in \`t\` | **Raises \`ValueError\`** if missing |
| \`sorted(t)\` | **Returns a \`list\`**, NOT a tuple! | Convert back via \`tuple(sorted(t))\` if needed |
| \`min(t)\`, \`max(t)\`, \`sum(t)\` | Smallest, largest, sum of comparable/numeric elements | Fails if mixing \`str\` and \`int\` |`,
      keyConcepts: [
        { title: 'Single-Element Tuple Comma Rule', explanation: 'Parentheses without a comma simply group expressions: (5) is int, whereas (5,) is a 1-element tuple.', codeExample: 'print(type((5)), type((5,)))  # int, tuple' },
        { title: 'sorted(t) Returns a List', explanation: 'Because tuples are immutable, tuples have NO .sort() method. Built-in sorted(t) returns a new sorted LIST.', codeExample: 't = (3, 1, 2)\ns = sorted(t)   # [1, 2, 3] (list!)' },
        { title: 'Tuple Unpacking & Swapping', explanation: 'Assigning a tuple to comma-separated variables unpacks every value cleanly in one step.', codeExample: 'name, age = ("Mira", 17)\na, b = b, a' }
      ],
      steps: [
        { num: 1, title: 'Create Including 1-Item Commas', badge: 'Create', desc: 'Always append a trailing comma for singletons: `(x,)` or `tuple(iterable)`.', snippet: 'single = ("ok",)' },
        { num: 2, title: 'Access & Slice Safely', badge: 'Index/Slice', desc: 'Use positive/negative indexing, + (with tuples), *, and `in`.', snippet: 't = t + (99,)' },
        { num: 3, title: 'Unpack & Process Nested Tuples', badge: 'Unpack', desc: 'Decompose nested tuples directly inside `for name, score in records:`.', snippet: 'for n, m in records: total += m' },
        { num: 4, title: 'Aggregate with Prescribed Built-ins', badge: 'Analyze', desc: 'Use len, count, index, min, max, sum, and sorted(t).', snippet: 'avg = sum(t) / len(t)' }
      ],
      syntaxAnatomy: [
        { token: '(x,)', role: 'Mandatory single-element tuple' },
        { token: 'a, b = b, a', role: 'Tuple packing/unpacking swap' },
        { token: 't.index(v)', role: 'First index or ValueError' },
        { token: 'sorted(t)', role: 'Returns NEW sorted list' },
        { token: 'tuple(seq)', role: 'Converts iterable to tuple' }
      ],
      conceptMindMap: {
        icon: '🔒',
        label: 'Python Tuples',
        branches: [
          { title: '1. Creation & Singles', nodes: ['(1, 2) & packing a = 1, 2', '(5,) tuple vs (5) int', 'tuple(seq) conversion'] },
          { title: '2. Operations & Slice', nodes: ['Index +/- and t[::-1]', 'Concatenation + (tuples only)', 'Repetition * & in/not in'] },
          { title: '3. Immutability & Unpack', nodes: ['No .append() / item assignment', 'Nested list mutation caveat', 'Unpacking & Nested tuples'] },
          { title: '4. Prescribed API', nodes: ['len, count, index', 'min, max, sum', 'sorted(t) -> returns list!'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Concatenating `(5)` instead of `(5,)` or calling `t.sort()`',
        wrongCode: 't = (1, 2)\nt = t + (3)   # TypeError: can only concatenate tuple (not "int") to tuple!\nt.sort()      # AttributeError: tuple has no attribute sort',
        whyFails: '`(3)` evaluates to an `int`, not a tuple, and immutable tuples lack mutating methods like `.sort()`.',
        rightTitle: 'Use trailing comma `(3,)` and built-in `sorted(t)`',
        rightCode: 't = (1, 2) + (3,)     # (1, 2, 3)\nas_list = sorted(t)   # [1, 2, 3]',
        whyWorks: 'The trailing comma turns `(3,)` into a tuple, and `sorted(t)` produces a sorted list without mutating `t`.'
      }],
      tips: [
        'In exams, `type(sorted((3, 1, 2)))` is ALWAYS `list`, never `tuple`!',
        '`sum()` works cleanly on numeric tuples, e.g., `sum((10, 20, 30)) == 60`, while `t.count()` returns `0` cleanly when missing.',
        'If unpacking fails with `ValueError: too many values to unpack`, check tuple length against variable count on LHS.'
      ],
      miniCheckpoints: [
        {
          id: 'u12_cp1',
          question: 'What is the output of:\n`t = (4, 1, 4, 2); x = sorted(t); print(type(x).__name__, t.count(4), t.index(2))`?',
          options: ['tuple 2 3', 'list 2 3', 'list 1 2', 'AttributeError'],
          correctOption: 1,
          explanation: '`sorted(t)` ALWAYS returns a `list`; `4` occurs twice; `2` is first at index `3`.'
        },
        {
          id: 'u12_cp2',
          question: 'Which statement executes WITHOUT raising an error on `t = ([10, 20], "AI")`?',
          options: ['t[0] = [99]', 't[1] = "ML"', 't[0].append(30)', 't.append("Data")'],
          correctOption: 2,
          explanation: 'The tuple holds a reference to a mutable inner list at `t[0]`; mutating that list via `.append(30)` leaves the tuple reference unchanged!'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Single-Item Comma Trap', '(x) vs (x,)', '⚠️', 'A trailing comma distinguishes a 1-element tuple from grouped parentheses.', 'a = (7)\nb = (7,)', 'Types', 'int  vs  tuple'),
        makeCardStage('Stage 2: Tuple Packing & Unpacking', 'Clean multi-variable binding', '📦', 'Comma-separated values pack into a tuple and unpack directly into LHS names.', 'rec = ("Asha", 92)\nname, score = rec', 'Unpacked', 'name="Asha", score=92'),
        makeCardStage('Stage 3: Prescribed Methods & Nesting', 'Read-only analytics', '📊', 'sorted(t) yields a list; min, max, sum, count, and index never modify t.', 't = (8, 3, 8)\nsorted(t), max(t)', 'Outputs', '[3, 8, 8] & 8')
      ]
    }),
    exercises: [
      {
        title: 'Tuple Creation, Singletons & `sorted()` Return Type',
        description: 'Identify subtle tuple traps around single-element commas, concatenation, and `sorted()`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Identify single-element tuple behavior and `sorted(t)` list return type.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What is printed by the Python code below?',
          codeSnippet: `t = (10,)\nt = t + (20, 5)\ns = sorted(t)\nprint(type(t).__name__, type(s).__name__, t.index(5))`,
          options: [
            'int tuple 2',
            'tuple tuple 2',
            'tuple list 2',
            'TypeError'
          ],
          correctOption: 2,
          explanation: '`(10,)` is a valid 1-tuple; concatenating `(20, 5)` forms `(10, 20, 5)` (tuple); `sorted(t)` returns a `list`; and `5` is at index `2`.'
        },
        hints: ['Check the return type of built-in `sorted()`.'],
        xpReward: 20
      },
      {
        title: 'Debug Tuple Concatenation & Immutability Errors',
        description: 'Fix the two tuple bugs in this snippet: (1) adding a missing single-tuple comma in concatenation, and (2) sorting via `sorted()` instead of calling `.sort()` on a tuple.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Fix single-element concatenation TypeError and immutable `.sort()` AttributeError.',
        starterCode: `scores = (40, 25)
scores = scores + (50)
scores.sort()
print(scores)`,
        solutionCode: `scores = (40, 25)
scores = scores + (50,)
sorted_scores = tuple(sorted(scores))
print(sorted_scores)`,
        testCases: {
          buggyCode: `scores = (40, 25)
scores = scores + (50)
scores.sort()
print(scores)`,
          errors: [
            { line: 2, description: '`(50)` is an `int`, not a tuple `(50,)`—concatenation raises TypeError.' },
            { line: 3, description: 'Tuples have no `.sort()` method (`AttributeError`). Use `sorted(scores)`.' }
          ],
          hint: 'Add a comma inside `(50,)` on line 2 and replace line 3 with `sorted(scores)`.',
          solutionCode: `scores = (40, 25)
scores = scores + (50,)
sorted_scores = tuple(sorted(scores))
print(sorted_scores)`,
          explanation: 'Use `(50,)` to make a 1-item tuple and built-in `sorted(scores)` to sort without mutating.'
        },
        hints: ['Check lines 2 and 3 carefully.'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: Tuple Immutability vs Nested Lists',
        description: 'Examine how immutability behaves when a tuple wraps a mutable list element.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Explain why mutable objects inside tuples can still mutate in place.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: 'Given `t = ([1, 2], 3)`, executing `t[0].append(4)` succeeds even though tuples are immutable.',
          reason: 'Tuple immutability forbids reassigning the element references stored in the tuple slots themselves, while mutable objects pointed to by those slots can still mutate internally.',
          correctOption: 0,
          explanation: 'Both A and R are true: `t[0]` still points to the same list object, so internal mutation via `.append(4)` does not alter the tuple’s references.'
        },
        hints: ['Does `t[0].append(4)` reassign `t[0]`, or modify the list `t[0]` points to?'],
        xpReward: 20
      },
      {
        title: 'Program: Tuple Max, Min & Mean Analyzer',
        description: 'Read space-separated integers into a **tuple** (`t = tuple(map(int, input().split()))`). Print:\n- `Tuple: <t>`\n- `Max: <max(t)> | Min: <min(t)>`\n- `Mean: <sum(t)/len(t) rounded to 2 decimals>`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Construct tuples with `tuple()` and compute `max`, `min`, `sum`, `len`.',
        starterCode: `t = tuple(map(int, input().split()))
`,
        solutionCode: `t = tuple(map(int, input().split()))
print(f"Tuple: {t}")
print(f"Max: {max(t)} | Min: {min(t)}")
print(f"Mean: {sum(t) / len(t):.2f}")`,
        testCases: [
          { input: '15 30 45', expectedOutput: 'Tuple: (15, 30, 45)\nMax: 45 | Min: 15\nMean: 30.00', isHidden: false },
          { input: '9', expectedOutput: 'Tuple: (9,)\nMax: 9 | Min: 9\nMean: 9.00', isHidden: false },
          { input: '-4 0 10 2', expectedOutput: 'Tuple: (-4, 0, 10, 2)\nMax: 10 | Min: -4\nMean: 2.00', isHidden: true }
        ],
        hints: ['Notice Python formats a 1-item tuple `t = (9,)` automatically with its trailing comma!'],
        xpReward: 20
      },
      {
        title: 'Program: Tuple Linear Search, Frequency & Assignment Swap',
        description: 'Read a line of space-separated integers into a tuple `t` (at least 2 elements), and an integer `target` on line 2.\n1. Perform linear search to find the first index of `target` (`-1` if absent) and count its frequency in `t`.\n2. Unpack the first and last items (`first, last = t[0], t[-1]`), swap them via tuple assignment (`first, last = last, first`), and print them.\n\nPrint:\n- `Index: <idx> | Freq: <freq>`\n- `SwappedEnds: <first> <last>`',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine linear search, frequency count, negative indexing, and tuple assignment swap.',
        starterCode: `t = tuple(map(int, input().split()))
target = int(input())
`,
        solutionCode: `t = tuple(map(int, input().split()))
target = int(input())

idx = -1
freq = 0
for i in range(len(t)):
    if t[i] == target:
        if idx == -1:
            idx = i
        freq += 1

first, last = t[0], t[-1]
first, last = last, first

print(f"Index: {idx} | Freq: {freq}")
print(f"SwappedEnds: {first} {last}")`,
        testCases: [
          { input: '10 25 10 40 10\n10', expectedOutput: 'Index: 0 | Freq: 3\nSwappedEnds: 10 10', isHidden: false },
          { input: '5 8 12 20\n99', expectedOutput: 'Index: -1 | Freq: 0\nSwappedEnds: 20 5', isHidden: false },
          { input: '3 9 9 7\n9', expectedOutput: 'Index: 1 | Freq: 2\nSwappedEnds: 7 3', isHidden: true }
        ],
        hints: ['Use tuple unpacking `first, last = last, first` after extracting `t[0]` and `t[-1]`.'],
        xpReward: 25
      },
      {
        title: 'Program: Nested Tuple Student Records Operations',
        description: 'Read an integer `n` followed by `n` lines each containing `<name> <marks>` (e.g. `Asha 88`). Build a **tuple of nested tuples**: `records = ((name1, marks1), ...)`.\nUsing tuple unpacking in a loop (`for name, marks in records:`), compute:\n- Highest-scoring student name and marks (first encountered if tied)\n- Class average marks rounded to 2 decimals\n\nPrint:\n- `Topper: <name> (<marks>)`\n- `Average: <avg:.2f>`',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Build and unpack nested tuples accurately.',
        starterCode: `n = int(input())
# Build nested tuple records and process using unpacking
`,
        solutionCode: `n = int(input())
temp = []
for _ in range(n):
    parts = input().split()
    temp.append((parts[0], int(parts[1])))
records = tuple(temp)

top_name, top_marks = records[0]
total = 0
for name, marks in records:
    total += marks
    if marks > top_marks:
        top_name, top_marks = name, marks

print(f"Topper: {top_name} ({top_marks})")
print(f"Average: {total / len(records):.2f}")`,
        testCases: [
          { input: '3\nAsha 88\nRohan 95\nMeera 91', expectedOutput: 'Topper: Rohan (95)\nAverage: 91.33', isHidden: false },
          { input: '2\nDev 70\nKiran 70', expectedOutput: 'Topper: Dev (70)\nAverage: 70.00', isHidden: true }
        ],
        hints: ['Build inner tuples `(name, int(marks))`, convert outer list via `tuple(temp)`, and unpack `for name, marks in records:`.'],
        xpReward: 30
      }
    ]
  },

  // =========================================================================
  // UNIT 13: DICTIONARIES
  // =========================================================================
  {
    unitNumber: 13,
    title: 'Dictionaries',
    expectedHours: 5.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Master Python dictionaries—mutable key-value mappings—covering creation, accessing, adding, updating, deleting, traversing, nested dictionaries, all 17 prescribed operations/methods (len, dict, keys, values, items, get, update, del, clear, fromkeys, copy, pop, popitem, setdefault, max, min, sorted), and real-world record management programs.',
      content: `# Unit 13: Dictionaries

A **dictionary (\`dict\`)** stores **unordered/insertion-ordered key-value pairs** enclosed in curly braces \`{key: value}\`.

---

## 1. Key-Value Rules & Mutability
- **Mutable collection:** You can add, modify, and remove pairs in place without changing \`id(d)\`.
- **Keys must be UNIQUE and IMMUTABLE (hashable):** Strings, numbers, or immutable tuples work as keys; **lists or dicts cannot be keys** (\`TypeError: unhashable type: 'list'\`). Duplicate keys overwrite earlier values silently!
- **Values can be ANYTHING:** Numbers, strings, lists, tuples, or nested dictionaries.

\`\`\`python
student = {"name": "Riya", "marks": 92}
student["marks"] = 95       # Update existing key
student["grade"] = "A"      # Add new key
\`\`\`

---

## 2. Traversal Techniques
- \`for k in d:\` or \`for k in d.keys():\` iterates over **keys**
- \`for v in d.values():\` iterates over **values**
- \`for k, v in d.items():\` unpacks **(key, value) tuples** directly

---

## 3. Nested Dictionaries
\`\`\`python
records = {
    "101": {"name": "Aarav", "marks": [85, 90]},
    "102": {"name": "Meera", "marks": [92, 96]}
}
print(records["102"]["name"])   # "Meera"
\`\`\`

---

## 4. All 17 Prescribed Dictionary Functions, Methods & \`del\`

| Operation | Behavior & Return Value | Key Pitfall / Edge Case |
|---|---|---|
| \`len(d)\` | Count of key-value pairs | Counts top-level keys only |
| \`dict(...)\` | Creates dict from kwargs/pairs (\`dict(a=1, b=2)\`, \`dict([('x', 9)])\`) | \`dict()\` creates empty \`{}\` (note: \`{}\` is empty dict, NOT empty set!) |
| \`d.keys()\` | Dynamic view of all keys | Supports \`list(d.keys())\` and iteration |
| \`d.values()\` | Dynamic view of all values | Reflects live updates to \`d\` |
| \`d.items()\` | Dynamic view of \`(key, value)\` tuples | Ideal for \`for k, v in d.items():\` |
| \`d.get(k[, default])\` | Returns \`d[k]\` if present, else \`default\` (\`None\` by default) | **Never raises \`KeyError\`**, unlike \`d[k]\`! |
| \`d.update(other)\` | Merges pairs from \`other\` into \`d\`, overwriting duplicate keys | Modifies \`d\` in place; returns \`None\` |
| \`del d[k]\` | Statement deleting key \`k\` (or \`del d\` deletes dict variable) | Raises \`KeyError\` if \`k\` missing |
| \`d.clear()\` | Removes ALL items leaving \`{}\` in place | Keeps same object \`id()\` |
| \`dict.fromkeys(keys[, val])\` | Class/method building new dict setting every key to \`val\` (\`None\` default) | **Trap:** If \`val\` is \`[]\`, ALL keys share the SAME list! |
| \`d.copy()\` | Returns shallow copy of \`d\` | Avoids top-level alias mutation |
| \`d.pop(k[, default])\` | Deletes \`k\` and **returns its value** | Raises \`KeyError\` if missing without \`default\` |
| \`d.popitem()\` | Removes & returns **last inserted \`(key, value)\` tuple** (LIFO) | Raises \`KeyError\` if empty |
| \`d.setdefault(k[, default])\` | If \`k\` exists returns \`d[k]\`; else **inserts \`k: default\`** and returns \`default\` | Unlike \`get()\`, modifies \`d\` when key is absent! |
| \`max(d)\` / \`min(d)\` | Largest / smallest **KEY** by default! | Use \`d.values()\` or \`key=d.get\` to compare values! |
| \`sorted(d)\` | Returns sorted list of **KEYS** (\`sorted(d.items())\` sorts pairs by key) | Never mutates \`d\` |`,
      keyConcepts: [
        { title: 'd[k] vs get() vs setdefault()', explanation: 'd[k] crashes with KeyError if absent; d.get(k, default) returns default without adding the key; d.setdefault(k, default) inserts AND returns default when absent.', codeExample: 'd = {"a": 1}\nprint(d.get("b", 0))         # 0 (d unchanged)\nprint(d.setdefault("b", 0))  # 0 (now d["b"]=0!)' },
        { title: 'Deletion: del vs pop() vs popitem() vs clear()', explanation: 'del d[k] removes silently; pop(k) deletes & returns value; popitem() removes & returns last (k, v) tuple; clear() empties all entries.', codeExample: 'val = d.pop("a", None)\nlast_pair = d.popitem()' },
        { title: 'max(d), min(d), sorted(d) Check KEYS by Default', explanation: 'Built-ins over a dict iterate its KEYS! To find key of highest value, use max(d, key=d.get) or loop items().', codeExample: 'scores = {"Ana": 88, "Ben": 95}\nbest_key = max(scores, key=scores.get)  # "Ben"' }
      ],
      steps: [
        { num: 1, title: 'Initialize & Mutate Pairs', badge: 'Create/Update', desc: 'Use unique immutable keys; add/update via `d[k] = v` or bulk `.update()`.', snippet: 'd = dict.fromkeys(["a", "b"], 0)' },
        { num: 2, title: 'Read Safely with get/setdefault', badge: 'Lookup', desc: 'Avoid KeyError on missing lookups using `d.get(k, "Not Found")`.', snippet: 'freq[ch] = freq.get(ch, 0) + 1' },
        { num: 3, title: 'Traverse & Aggregate Entries', badge: 'Iterate', desc: 'Unpack key-value pairs cleanly via `d.items()` and sort keys via `sorted(d)`.', snippet: 'for k, v in sorted(d.items()): print(k, v)' },
        { num: 4, title: 'Model Nested Records', badge: 'Nested Dict', desc: 'Store multi-field student/employee profiles as nested dictionaries keyed by ID/name.', snippet: 'db["101"]["salary"] += 5000' }
      ],
      syntaxAnatomy: [
        { token: 'd.get(k, 0)', role: 'Safe lookup (no insert, no KeyError)' },
        { token: 'd.setdefault(k, [])', role: 'Gets or inserts default' },
        { token: 'd.items()', role: 'Iterable of (key, value) tuples' },
        { token: 'd.pop(k)', role: 'Deletes key & returns value' },
        { token: 'dict.fromkeys(ks, 0)', role: 'Builds uniform-value dict' }
      ],
      conceptMindMap: {
        icon: '🗂️',
        label: 'Python Dictionaries',
        branches: [
          { title: '1. Core Structure', nodes: ['Unique immutable keys', 'Mutable values & dynamic size', 'Nested dicts {id: {fields}}'] },
          { title: '2. Safe Access & Build', nodes: ['d[k] vs d.get(k, fallback)', 'setdefault & update', 'dict() & fromkeys(keys, val)'] },
          { title: '3. Deletion & Copy', nodes: ['del d[k] & clear()', 'pop(k) vs popitem()', 'Shallow d.copy()'] },
          { title: '4. Views & Analytics', nodes: ['keys(), values(), items()', 'len, max, min, sorted (keys!)', 'Freq, Marks, Salaries, States'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Using mutable lists as keys or sharing one list in `dict.fromkeys()`',
        wrongCode: 'bad = {[1, 2]: "ok"}                 # TypeError: unhashable type: list\ngroups = dict.fromkeys(["A", "B"], [])\ngroups["A"].append(1)              # Mutates groups["B"] TOO!',
        whyFails: 'Dictionary keys are hashed so mutable lists raise `TypeError`. Also `fromkeys(..., [])` points every key to the exact SAME list object.',
        rightTitle: 'Use immutable tuple keys & loop fresh lists per key',
        rightCode: 'good = {(1, 2): "ok"}\ngroups = {k: [] for k in ["A", "B"]}\ngroups["A"].append(1)              # groups["B"] stays []',
        whyWorks: 'Tuples of immutables are hashable, and dict comprehension creates a distinct `[]` per key.'
      }],
      tips: [
        '`d.get(k, 0)` does NOT modify `d`, whereas `d.setdefault(k, 0)` inserts `k: 0` into `d` if `k` wasn’t there!',
        'Watch `max(d)` / `sorted(d)`: they compare **keys** alphabetically/numerically, NOT values unless you pass `d.values()` or `key=d.get`.',
        'Empty `{}` creates an empty **dict**, NOT a set; use `set()` for an empty set.'
      ],
      miniCheckpoints: [
        {
          id: 'u13_cp1',
          question: 'What are `d` and the return value after:\n`d = {"x": 10}; r = d.setdefault("y", 20); g = d.get("z", 30)`?',
          options: ["r=20, g=30, len(d)=1", "r=20, g=30, len(d)=2", "r=20, g=None, len(d)=3", "KeyError on 'z'"],
          correctOption: 1,
          explanation: '`setdefault("y", 20)` inserts `"y": 20` (length becomes 2) and returns 20; `get("z", 30)` returns 30 without inserting `"z"`.'
        },
        {
          id: 'u13_cp2',
          question: 'Given `marks = {"Asha": 95, "Zoya": 72}`, what does `max(marks)` return?',
          options: ['95', '"Asha"', '"Zoya"', '(\'Asha\', 95)'],
          correctOption: 2,
          explanation: '`max(dict)` compares dictionary KEYS directly—alphabetically `"Zoya" > "Asha"`!'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Key-Value Hashing', 'Unique Immutable Keys', '🔑', 'Strings, numbers, and tuples hash cleanly; values update in place.', 'd = {"IN": "Delhi"}\nd["IN"] = "New Delhi"', 'Dict State', '{"IN": "New Delhi"}'),
        makeCardStage('Stage 2: get() vs setdefault()', 'Missing-key behaviors', '🛡️', 'get returns fallback safely; setdefault inserts fallback into d when absent.', 'd = {"a": 1}\nd.get("b", 0)         # no insert\nd.setdefault("b", 5)  # inserts!', 'Final d', '{"a": 1, "b": 5}'),
        makeCardStage('Stage 3: Views, Pop & Nested Dicts', 'items(), pop(), popitem()', '🗂️', 'Loop d.items() for pairs, pop(k) for targeted removal, nested dicts for entities.', 'd = {"x": 1, "y": 2}\nk, v = d.popitem()', 'Popped LIFO Pair', '(\'y\', 2)')
      ]
    }),
    exercises: [
      {
        title: 'Dictionary Methods: `fromkeys`, `update`, `pop`, `popitem`, & `max`',
        description: 'Predict exact dictionary state and return values across prescribed dictionary methods.',
        difficulty: 'intermediate',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'analyze',
        learningObjective: 'Distinguish `fromkeys`, `update`, `pop`, `popitem`, and key-based `max()`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'What is printed by executing the code snippet below?',
          codeSnippet: `d = dict.fromkeys(["a", "b"], 5)\nd.update({"b": 9, "c": 2})\nv = d.pop("a")\nprint(v, max(d), len(d))`,
          options: [
            '5 9 2',
            '5 c 2',
            'None b 3',
            'KeyError'
          ],
          correctOption: 1,
          explanation: '`fromkeys` creates `{"a": 5, "b": 5}`. `update` changes `"b"` to 9 and adds `"c": 2`. `pop("a")` deletes `"a"` and returns `5`. Now `d = {"b": 9, "c": 2}`, so `max(d)` compares KEYS -> `"c"`, and `len(d)` is `2`!'
        },
        hints: ['Remember `max(d)` compares dictionary keys (`"b"` vs `"c"`), not values!'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: `update`, `setdefault`, `pop`, & `del`',
        description: 'Trace dictionary length (`len(d)`) and extracted scalar result across **4** steps below (`"-"` when statement returns nothing / None).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Trace dictionary mutations carefully across update, setdefault, del, and pop.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `d = {"p": 10, "q": 20}
x = d.setdefault("p", 99)   # Step 1
d.update({"r": 30})         # Step 2
del d["q"]                  # Step 3
x = d.pop("r")              # Step 4`,
          tableHeaders: ['Step', 'len(d)', 'x'],
          expectedRows: [
            ['1', '2', '10'],
            ['2', '3', '10'],
            ['3', '2', '10'],
            ['4', '1', '30']
          ],
          explanation: 'Step 1: "p" already exists so setdefault keeps 10 and returns 10 (len=2). Step 2: update adds "r" (len=3, x still 10). Step 3: del removes "q" (len=2). Step 4: pop("r") deletes "r" leaving {"p": 10} (len=1) and sets x=30.'
        },
        hints: ['Watch Step 1 carefully: `setdefault` does NOT overwrite an existing key!'],
        xpReward: 25
      },
      {
        title: 'Debug KeyError & Mutable List Key Bug',
        description: 'Fix both dictionary errors in this lookup snippet so it uses an immutable tuple key `(101, "CS")` and `.get()` safely without crashing on missing keys.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'code_debug',
        bloomsLevel: 'analyze',
        learningObjective: 'Replace unhashable list keys and unsafe `d[missing]` indexing.',
        starterCode: `records = {[101, "CS"]: "Aarav"}
key_lookup = (102, "CS")
print(records[key_lookup])`,
        solutionCode: `records = {(101, "CS"): "Aarav"}
key_lookup = (102, "CS")
print(records.get(key_lookup, "Not Found"))`,
        testCases: {
          buggyCode: `records = {[101, "CS"]: "Aarav"}
key_lookup = (102, "CS")
print(records[key_lookup])`,
          errors: [
            { line: 1, description: 'List `[101, "CS"]` is mutable/unhashable and cannot be a dict key.' },
            { line: 3, description: 'Direct `records[key_lookup]` raises `KeyError` when missing.' }
          ],
          hint: 'Change `[101, "CS"]` to tuple `(101, "CS")` on line 1, and use `records.get(...)` on line 3.',
          solutionCode: `records = {(101, "CS"): "Aarav"}
key_lookup = (102, "CS")
print(records.get(key_lookup, "Not Found"))`,
          explanation: 'Dict keys must be hashable (tuples instead of lists), and `.get(key, default)` avoids KeyError.'
        },
        hints: ['Check lines 1 and 3 for unhashable type & missing key errors.'],
        xpReward: 25
      },
      {
        title: 'Program: Student Marks Dict — Highest & Lowest Marks',
        description: 'Read `n`, followed by `n` lines of `<name> <marks>` into a dictionary `marks_dict`.\nFind the student with the **highest** marks and the **lowest** marks (using `max`/`min` with `key=marks_dict.get`, first seen wins ties).\nPrint:\n- `Count: <len(marks_dict)>`\n- `Highest: <name> (<marks>)`\n- `Lowest: <name> (<marks>)`',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Populate dictionary records and compute max/min value owners.',
        starterCode: `n = int(input())
marks_dict = {}
`,
        solutionCode: `n = int(input())
marks_dict = {}
for _ in range(n):
    name, score = input().split()
    marks_dict[name] = int(score)

top_name = max(marks_dict, key=marks_dict.get)
low_name = min(marks_dict, key=marks_dict.get)
print(f"Count: {len(marks_dict)}")
print(f"Highest: {top_name} ({marks_dict[top_name]})")
print(f"Lowest: {low_name} ({marks_dict[low_name]})")`,
        testCases: [
          { input: '3\nRiya 88\nKabir 96\nDev 74', expectedOutput: 'Count: 3\nHighest: Kabir (96)\nLowest: Dev (74)', isHidden: false },
          { input: '2\nAna 50\nBen 90', expectedOutput: 'Count: 2\nHighest: Ben (90)\nLowest: Ana (50)', isHidden: true }
        ],
        hints: ['`max(d, key=d.get)` finds the key whose mapped value is largest!'],
        xpReward: 25
      },
      {
        title: 'Program: Employee Salary Dictionary — Update & Search Records',
        description: 'Read `n` followed by `n` lines of `<emp_name> <salary>` (int) into `salaries`.\nThen read two more lines:\n- Line `n+2`: `<upd_name> <new_salary>` (update or add this record using `.update()`)\n- Line `n+3`: `<query_name>` (search this employee using `.get()`)\n\nPrint:\n- `Search: <salary or Not Found>`\n- Remaining records sorted alphabetically by employee name: `Records: <name1>:<sal1>, <name2>:<sal2>, ...`',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Combine `.update()`, `.get()`, and `sorted(salaries.items())` in record management.',
        starterCode: `n = int(input())
salaries = {}
`,
        solutionCode: `n = int(input())
salaries = {}
for _ in range(n):
    name, sal = input().split()
    salaries[name] = int(sal)

u_name, u_sal = input().split()
salaries.update({u_name: int(u_sal)})
q_name = input().strip()

print(f"Search: {salaries.get(q_name, 'Not Found')}")
formatted = ", ".join(f"{k}:{v}" for k, v in sorted(salaries.items()))
print(f"Records: {formatted}")`,
        testCases: [
          { input: '2\nNeha 45000\nAmit 52000\nNeha 48000\nNeha', expectedOutput: 'Search: 48000\nRecords: Amit:52000, Neha:48000', isHidden: false },
          { input: '2\nRaj 30000\nSimran 40000\nKiran 35000\nVikram', expectedOutput: 'Search: Not Found\nRecords: Kiran:35000, Raj:30000, Simran:40000', isHidden: true }
        ],
        hints: ['Use `salaries.update({u_name: int(u_sal)})` and `sorted(salaries.items())`.'],
        xpReward: 30
      },
      {
        title: 'Program: State & Capital Dictionary Lookup',
        description: 'Read `n` followed by `n` lines formatted `<State>:<Capital>` (colon-separated so multi-word states work cleanly!), then read a query `<State>` on the final line.\nPrint `Capital: <capital>` if found, or `Capital: Unknown` using `.get()`.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Parse delimited pairs into a dictionary and look up safely.',
        starterCode: `n = int(input())
capitals = {}
`,
        solutionCode: `n = int(input())
capitals = {}
for _ in range(n):
    state, cap = input().split(":", 1)
    capitals[state.strip()] = cap.strip()

query = input().strip()
print(f"Capital: {capitals.get(query, 'Unknown')}")`,
        testCases: [
          { input: '3\nPunjab:Chandigarh\nRajasthan:Jaipur\nKerala:Thiruvananthapuram\nPunjab', expectedOutput: 'Capital: Chandigarh', isHidden: false },
          { input: '2\nGoa:Panaji\nAssam:Dispur\nBihar', expectedOutput: 'Capital: Unknown', isHidden: true }
        ],
        hints: ['Split each entry with `.split(":", 1)` and strip whitespace.'],
        xpReward: 20
      },
      {
        title: 'Program: Character Frequency Dictionary (Sorted Display)',
        description: 'Read a string `s` (ignore spaces). Build a dictionary counting how often each non-space character appears, and print each `char:count` sorted alphabetically by character (`sorted(freq.items())`) separated by single spaces.',
        difficulty: 'beginner',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Build frequency maps using `get()`/`setdefault()` and sort dictionary items.',
        starterCode: `s = input()
`,
        solutionCode: `s = input()
freq = {}
for ch in s:
    if not ch.isspace():
        freq[ch] = freq.get(ch, 0) + 1
print(" ".join(f"{k}:{v}" for k, v in sorted(freq.items())))`,
        testCases: [
          { input: 'banana', expectedOutput: 'a:3 b:1 n:2', isHidden: false },
          { input: 'hi hi', expectedOutput: 'h:2 i:2', isHidden: true }
        ],
        hints: ['Iterate over `sorted(freq.items())` so characters print alphabetically!'],
        xpReward: 25
      },
      {
        title: 'Program: Nested Dictionary Student Result Management',
        description: 'Read `n` followed by `n` lines formatted `<roll> <name> <m1> <m2> <m3>`.\nStore each student in a **nested dictionary** keyed by `roll`: `students[roll] = {"name": name, "marks": [m1, m2, m3]}`.\nThen read a query `roll` on the last line.\nIf found, compute `total = sum(marks)` and `pct = total / 3`, and print `<name>: Total=<total>, Pct=<pct:.2f>, Status=<Pass if pct >= 40 else Fail>`; otherwise print `Student Not Found`.',
        difficulty: 'intermediate',
        scaffoldLevel: 'independent',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Construct, store, and query nested dictionaries cleanly.',
        starterCode: `n = int(input())
students = {}
`,
        solutionCode: `n = int(input())
students = {}
for _ in range(n):
    parts = input().split()
    roll = parts[0]
    name = parts[1]
    marks = [int(parts[2]), int(parts[3]), int(parts[4])]
    students[roll] = {"name": name, "marks": marks}

q_roll = input().strip()
rec = students.get(q_roll)
if rec is None:
    print("Student Not Found")
else:
    total = sum(rec["marks"])
    pct = total / 3
    status = "Pass" if pct >= 40 else "Fail"
    print(f"{rec['name']}: Total={total}, Pct={pct:.2f}, Status={status}")`,
        testCases: [
          { input: '2\n101 Asha 85 90 95\n102 Dev 30 35 40\n101', expectedOutput: 'Asha: Total=270, Pct=90.00, Status=Pass', isHidden: false },
          { input: '2\n101 Asha 85 90 95\n102 Dev 30 35 40\n102', expectedOutput: 'Dev: Total=105, Pct=35.00, Status=Fail', isHidden: false },
          { input: '1\n101 Asha 85 90 95\n999', expectedOutput: 'Student Not Found', isHidden: true }
        ],
        hints: ['Retrieve nested record safely with `rec = students.get(q_roll)`.'],
        xpReward: 30
      }
    ]
  },

  // =========================================================================
  // UNIT 14: PYTHON MODULES
  // =========================================================================
  {
    unitNumber: 14,
    title: 'Python Modules',
    expectedHours: 4.0,
    unlockThreshold: 80,
    description: buildTheoryJson({
      summary: 'Learn modular code organization in Python using import, from-import, and module aliases across standard built-in modules—covering every prescribed member of math (pi, e, sqrt, ceil, floor, pow, fabs, sin, cos, tan), random (random, randint, randrange), and statistics (mean, median, mode).',
      content: `# Unit 14: Python Modules

A **module** is simply a \`.py\` file containing reusable functions, classes, and constants organized into its own namespace.

---

## 1. Importing Modules & Aliases
| Syntax | Meaning & Namespace Effect | Example |
|---|---|---|
| \`import math\` | Loads module under \`math\` namespace (prevents name clashes) | \`math.sqrt(25) -> 5.0\` |
| \`import math as m\` | Assigns shorter **module alias** \`m\` | \`m.sqrt(25) -> 5.0\` |
| \`from math import sqrt, pi\` | Imports specific symbols directly (no prefix needed) | \`sqrt(25) -> 5.0\` |
| \`from math import *\` | Wildcard import of all public names (**avoid**: risks name collisions) | \`pi -> 3.14159...\` |

---

## 2. \`math\` Module (Constants & Functions)
*(Note: All math functions work on reals; \`sqrt\`, \`pow\`, \`fabs\`, \`sin\`, \`cos\`, \`tan\` return **\`float\`**, while \`ceil\` & \`floor\` return **\`int\`** in Python 3!)*

| Name | Behavior | Example & Result |
|---|---|---|
| \`math.pi\` | Circle constant $\\pi \\approx 3.141592653589793$ | \`2 * math.pi * r\` |
| \`math.e\` | Euler's number $e \\approx 2.718281828459045$ | \`math.e\` |
| \`math.sqrt(x)\` | Square root ($x \\ge 0$; \`ValueError\` if $x < 0$) | \`math.sqrt(16) -> 4.0\` |
| \`math.ceil(x)\` | Smallest integer $\\ge x$ (**rounds UP toward \`+infinity\`**) | \`math.ceil(3.1) -> 4\`, \`math.ceil(-3.8) -> -3\` |
| \`math.floor(x)\` | Largest integer $\\le x$ (**rounds DOWN toward \`-infinity\`**) | \`math.floor(3.9) -> 3\`, \`math.floor(-3.1) -> -4\` |
| \`math.pow(x, y)\` | Returns \`float(x ** y)\` | \`math.pow(2, 3) -> 8.0\` |
| \`math.fabs(x)\` | Absolute value as **\`float\`** | \`math.fabs(-7) -> 7.0\` |
| \`math.sin(rad)\` | Sine of angle in **radians** | \`math.sin(math.pi / 2) -> 1.0\` |
| \`math.cos(rad)\` | Cosine of angle in **radians** | \`math.cos(0) -> 1.0\` |
| \`math.tan(rad)\` | Tangent of angle in **radians** | \`math.tan(math.pi / 4) -> 1.0\` |

> **Degree -> Radian Trap:** Pass radians (convert degrees via \`math.radians(deg)\`, e.g., \`math.sin(math.radians(90))\`)—never pass raw degrees like \`math.sin(90)\`!

---

## 3. \`random\` Module (Pseudorandom Generation)
| Function | Range & Endpoint Inclusion | Exam Trap |
|---|---|---|
| \`random.random()\` | Float $x$ in **$[0.0, 1.0)$** (\`0.0 <= x < 1.0\`) | Never returns \`1.0\`! |
| \`random.randint(a, b)\` | Random integer **$a \\le N \\le b$** (**BOTH \`a\` AND \`b\` included!**) | \`randint(1, 6)\` can return \`6\` |
| \`random.randrange(start, stop[, step])\` | Random integer from \`range(start, stop, step)\` (**\`stop\` EXCLUDED!**) | \`randrange(1, 6)\` returns \`1..5\` only! |

---

## 4. \`statistics\` Module (Central Tendency)
| Function | Meaning & Edge Cases | Example (\`data = [10, 20, 20, 30]\`) |
|---|---|---|
| \`statistics.mean(data)\` | Arithmetic average | \`20.0\` (or \`20\`) |
| \`statistics.median(data)\` | Middle value (averages two middle items if even count) | \`20.0\` |
| \`statistics.mode(data)\` | Most frequent value (first tie winner in Python 3.8+) | \`20\` |`,
      keyConcepts: [
        { title: 'randint(a, b) vs randrange(a, b)', explanation: 'randint(a, b) includes BOTH endpoints [a, b]; randrange(a, b) follows range() and EXCLUDES upper bound b.', codeExample: 'random.randint(1, 3)    # {1, 2, 3}\nrandom.randrange(1, 3)  # {1, 2} only!' },
        { title: 'ceil() & floor() on Negative Numbers', explanation: 'ceil moves right toward +inf (-3.8 -> -3); floor moves left toward -inf (-3.1 -> -4).', codeExample: 'math.ceil(-3.8), math.floor(-3.1)  # (-3, -4)' },
        { title: 'Namespace Isolation with import vs from', explanation: '`import math` keeps functions prefixed as `math.sqrt()`; `import math as m` aliases it; `from math import sqrt` binds directly.', codeExample: 'import math as m\nfrom statistics import mean' }
      ],
      steps: [
        { num: 1, title: 'Choose Clean Import Style', badge: 'Imports', desc: 'Prefer explicit `import mod`, `import mod as alias`, or named `from mod import fn`.', snippet: 'import math as m\nfrom statistics import mean, median, mode' },
        { num: 2, title: 'Convert Angles for Trig', badge: 'math', desc: 'Convert degrees to radians via `(deg * math.pi / 180)` or `math.radians(deg)`.', snippet: 'math.sin(math.radians(30))  # 0.5' },
        { num: 3, title: 'Audit Random Bounds Carefully', badge: 'random', desc: 'Check inclusive `randint(a, b)` vs half-open `randrange(a, b)` and `[0, 1)` for `random()`.', snippet: '10 + int(random.random() * 5)  # 10..14' },
        { num: 4, title: 'Compute Stats Directly', badge: 'statistics', desc: 'Pass non-empty numeric lists/tuples to `mean`, `median`, and `mode`.', snippet: 'mean(nums), median(nums), mode(nums)' }
      ],
      syntaxAnatomy: [
        { token: 'import math as m', role: 'Module alias binding' },
        { token: 'math.ceil(-2.3)', role: 'Rounds UP toward +inf (-2)' },
        { token: 'math.floor(-2.3)', role: 'Rounds DOWN toward -inf (-3)' },
        { token: 'random.randint(1, 6)', role: 'Inclusive 1..6' },
        { token: 'random.randrange(1, 6)', role: 'Exclusive stop (1..5)' }
      ],
      conceptMindMap: {
        icon: '📦',
        label: 'Python Modules',
        branches: [
          { title: '1. Import Mechanics', nodes: ['import module', 'from module import name', 'Module alias: import mod as m'] },
          { title: '2. math Module', nodes: ['pi, e, sqrt, pow, fabs', 'ceil & floor (int returns)', 'sin, cos, tan (radians!)'] },
          { title: '3. random Module', nodes: ['random() -> [0.0, 1.0)', 'randint(a, b) -> a..b inclusive', 'randrange(a, b, step) -> b excl.'] },
          { title: '4. statistics Module', nodes: ['mean() arithmetic avg', 'median() middle value', 'mode() most frequent item'] }
        ]
      },
      commonMistakes: [{
        wrongTitle: 'Passing degrees to `math.sin(90)` or forgetting `randrange` excludes stop',
        wrongCode: 'import math, random\nprint(math.sin(90))          # 0.8939... (uses 90 RADIANS!)\nroll = random.randrange(1, 6)# Can NEVER roll 6!',
        whyFails: 'Trig functions expect radians, and `randrange(1, 6)` mirrors `range(1, 6)` leaving out `6`.',
        rightTitle: 'Convert degrees to radians & use `randint(1, 6)` when 6 is inclusive',
        rightCode: 'import math, random\nprint(round(math.sin(math.radians(90)), 2))  # 1.0\nroll = random.randint(1, 6)                  # 1..6',
        whyWorks: 'Degree-to-radian conversion aligns math angles accurately, and `randint` includes both endpoints.'
      }],
      tips: [
        '`math.pow(2, 3)` always returns `8.0` (`float`), whereas `2 ** 3` returns `8` (`int`). Similarly `math.fabs(-5)` returns `5.0` while `abs(-5)` returns `5`.',
        'On `random.randrange(start, stop, step)`, remember BOTH stop-exclusion AND step sizing: `randrange(2, 10, 2)` picks strictly from `{2, 4, 6, 8}`.',
        'Avoid `from random import *` and `from math import *` in the same file cleanly so identical symbol names never shadow each other.'
      ],
      miniCheckpoints: [
        {
          id: 'u14_cp1',
          question: 'Which values CAN `random.randrange(1, 10, 3)` return?',
          options: ['Any of {1, 4, 7, 10}', 'Only {1, 4, 7}', 'Any integer from 1 to 9', 'Only {1, 3, 6, 9}'],
          correctOption: 1,
          explanation: '`range(1, 10, 3)` yields 1, 4, 7 (next is 10, which equals stop and is excluded).'
        },
        {
          id: 'u14_cp2',
          question: 'What is returned by `math.ceil(-5.1) + math.floor(-5.1)`?',
          options: ['-10', '-11', '-12', '-9'],
          correctOption: 1,
          explanation: '`math.ceil(-5.1)` rounds up to `-5`, and `math.floor(-5.1)` rounds down to `-6`, so `-5 + (-6) = -11`!'
        }
      ],
      animStages: [
        makeCardStage('Stage 1: Import & Namespace Aliases', 'import / from / as', '📥', 'Control symbol visibility cleanly using module namespaces or aliases.', 'import math as m\nfrom statistics import mean', 'Calls', 'm.sqrt(9)  &  mean([2,4])'),
        makeCardStage('Stage 2: math Constants & Rounding', 'pi, e, fabs, ceil, floor, trig', '📐', 'floor goes toward -inf, ceil goes toward +inf, trig expects radians.', 'math.ceil(-3.2), math.floor(-3.2)\nmath.fabs(-4)', 'Outputs', '-3, -4  &  4.0'),
        makeCardStage('Stage 3: random Ranges & statistics', 'Inclusive vs Exclusive Bounds', '🎲', 'randint includes b; randrange excludes stop; statistics computes mean/median/mode.', 'randint(1, 5) -> 1..5\nrandrange(1, 5) -> 1..4', 'Bounds Check', '5 included vs excluded')
      ]
    }),
    exercises: [
      {
        title: 'Import Forms & `random.randint` vs `random.randrange`',
        description: 'Determine valid import syntax and exact integer range bounds generated by `random` functions.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'mcq',
        bloomsLevel: 'understand',
        learningObjective: 'Distinguish `import`, `from-import`, aliases, `random()`, `randint()`, and `randrange()`.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          question: 'Which statement guarantees selecting an integer strictly from the set `{10, 15, 20, 25}`?',
          codeSnippet: `import random`,
          options: [
            'random.randint(10, 25)',
            'random.randrange(10, 25, 5)',
            'random.randrange(10, 26, 5)',
            '10 + int(random.random() * 25)'
          ],
          correctOption: 2,
          explanation: '`randrange(10, 25, 5)` excludes stop `25` giving `{10, 15, 20}`. Setting stop to `26` cleanly generates `{10, 15, 20, 25}`!'
        },
        hints: ['Remember `randrange` stops strictly BEFORE its second argument!'],
        xpReward: 20
      },
      {
        title: 'Modules Cloze: `math` Aliasing & `statistics` Analytics',
        description: 'Complete the missing module import alias, `math` calls, and `statistics` functions.',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'fill_blank',
        bloomsLevel: 'apply',
        learningObjective: 'Apply `import ... as ...`, `from ... import ...`, `math`, and `statistics` methods.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeTemplate: `import math __BLANK_1__ m
from statistics import mean, median, __BLANK_2__
r = 5
area = m.__BLANK_3__ * m.pow(r, 2)
data = [10, 20, 20, 30]
print(round(area, 2), mean(data), median(data), mode(data))`,
          blanks: [
            { id: 1, expected: ['as'], hint: 'Keyword used to give module `math` the alias `m`' },
            { id: 2, expected: ['mode'], hint: 'Third prescribed central tendency function in statistics' },
            { id: 3, expected: ['pi'], hint: 'Circle constant attribute inside math module' }
          ],
          explanation: 'Use `import math as m`, import `mode` from `statistics`, and access `m.pi`.'
        },
        hints: ['Alias keyword is `as`, constant is `pi`, and statistical mode is `mode`.'],
        xpReward: 20
      },
      {
        title: 'Assertion-Reason: `math.ceil()` / `floor()` & `fabs()` Types',
        description: 'Reason about return types and rounding direction for `math` module functions.',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'assertion_reason',
        bloomsLevel: 'analyze',
        learningObjective: 'Distinguish `math.fabs` float return from `abs` and negative rounding behavior.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          assertion: '`math.ceil(-4.7)` evaluates to `-4` while `math.floor(-4.7)` evaluates to `-5`.',
          reason: '`math.ceil(x)` always returns the smallest integer greater than or equal to `x`, whereas `math.floor(x)` returns the largest integer less than or equal to `x`.',
          correctOption: 0,
          explanation: 'Both A and R are true: since `-5 < -4.7 < -4`, ceiling rounds up to `-4` and floor rounds down to `-5`.'
        },
        hints: ['Compare `-5`, `-4.7`, and `-4` on the number line!'],
        xpReward: 20
      },
      {
        title: 'Dry-Run Trace: `math` Constants, `pow`, `fabs`, `ceil`, & `floor`',
        description: 'Compute the exact evaluated string outputs across **4** `math` function calls (watch int vs `.0` float return types!).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'code_trace',
        bloomsLevel: 'analyze',
        learningObjective: 'Predict exact return values and int/float types of `math` functions.',
        starterCode: '',
        solutionCode: '',
        testCases: {
          codeSnippet: `import math
a = math.ceil(-2.9)     # Row 1
b = math.floor(-2.9)    # Row 2
c = math.fabs(-9)       # Row 3
d = math.pow(3, 2)      # Row 4`,
          tableHeaders: ['Variable', 'Expression', 'Result (exact repr)'],
          expectedRows: [
            ['a', 'math.ceil(-2.9)', '-2'],
            ['b', 'math.floor(-2.9)', '-3'],
            ['c', 'math.fabs(-9)', '9.0'],
            ['d', 'math.pow(3, 2)', '9.0']
          ],
          explanation: 'ceil/floor return int (`-2` and `-3`), while math.fabs() and math.pow() always return float (`9.0`).'
        },
        hints: ['Remember `fabs` and `pow` from `math` always include `.0`!'],
        xpReward: 25
      },
      {
        title: 'Program: Scientific & Geometric Calculator Using `math` Module',
        description: 'Using `import math`, read three lines:\n1. Float `x` (can be negative!)\n2. Float radius `r` (`r >= 0`)\n3. Integer angle `deg` in degrees\n\nCompute and print 4 lines rounded to 2 decimals:\n- `FabsSqrt: <math.sqrt(math.fabs(x)):.2f> | CeilFloor: <math.ceil(x)> <math.floor(x)>`\n- `PowerE: <math.pow(math.fabs(x), 2) + math.e:.2f>`\n- `CircleArea: <math.pi * r * r:.2f>`\n- `Trig: sin=<sin:.2f> cos=<cos:.2f> tan=<tan:.2f>` (convert `deg` using `math.radians(deg)`, assume `cos != 0`).',
        difficulty: 'intermediate',
        scaffoldLevel: 'semi_guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Use `math.pi`, `math.e`, `sqrt`, `ceil`, `floor`, `pow`, `fabs`, `sin`, `cos`, and `tan`.',
        starterCode: `import math
x = float(input())
r = float(input())
deg = int(input())
`,
        solutionCode: `import math

x = float(input())
r = float(input())
deg = int(input())

rad = math.radians(deg)
ax = math.fabs(x)
print(f"FabsSqrt: {math.sqrt(ax):.2f} | CeilFloor: {math.ceil(x)} {math.floor(x)}")
print(f"PowerE: {math.pow(ax, 2) + math.e:.2f}")
print(f"CircleArea: {math.pi * r * r:.2f}")
print(f"Trig: sin={math.sin(rad):.2f} cos={math.cos(rad):.2f} tan={math.tan(rad):.2f}")`,
        testCases: [
          { input: '-4.2\n3\n45', expectedOutput: 'FabsSqrt: 2.05 | CeilFloor: -4 -5\nPowerE: 20.36\nCircleArea: 28.27\nTrig: sin=0.71 cos=0.71 tan=1.00', isHidden: false },
          { input: '9.0\n2\n0', expectedOutput: 'FabsSqrt: 3.00 | CeilFloor: 9 9\nPowerE: 83.72\nCircleArea: 12.57\nTrig: sin=0.00 cos=1.00 tan=0.00', isHidden: true }
        ],
        hints: ['Convert degrees cleanly via `rad = math.radians(deg)` before passing into `sin`, `cos`, `tan`.'],
        xpReward: 30
      },
      {
        title: 'Program: Central Tendency Analyzer Using `statistics` Module',
        description: 'Using `statistics.mean`, `statistics.median`, and `statistics.mode`, read a single line of space-separated integers `nums`.\nPrint:\n- `Mean: <mean:.2f>`\n- `Median: <median:.2f>`\n- `Mode: <mode>`',
        difficulty: 'beginner',
        scaffoldLevel: 'guided',
        exerciseType: 'coding',
        bloomsLevel: 'apply',
        learningObjective: 'Compute dataset summary metrics using `statistics.mean`, `median`, and `mode`.',
        starterCode: `import statistics
nums = list(map(int, input().split()))
`,
        solutionCode: `import statistics

nums = list(map(int, input().split()))
print(f"Mean: {statistics.mean(nums):.2f}")
print(f"Median: {statistics.median(nums):.2f}")
print(f"Mode: {statistics.mode(nums)}")`,
        testCases: [
          { input: '10 20 20 30 40', expectedOutput: 'Mean: 24.00\nMedian: 20.00\nMode: 20', isHidden: false },
          { input: '5 15 15 25', expectedOutput: 'Mean: 15.00\nMedian: 15.00\nMode: 15', isHidden: false },
          { input: '8 4 8 12 20 8', expectedOutput: 'Mean: 10.00\nMedian: 8.00\nMode: 8', isHidden: true }
        ],
        hints: ['Call `statistics.mean(nums)`, `statistics.median(nums)`, and `statistics.mode(nums)`.'],
        xpReward: 25
      }
    ]
  }
];

module.exports = { unitsPart3 };
