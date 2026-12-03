const { spawnSync } = require('child_process');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const { unitsPart1 } = require('./data/pythonCurriculumPart1');
const { unitsPart2 } = require('./data/pythonCurriculumPart2');
const { unitsPart3 } = require('./data/pythonCurriculumPart3');

const prisma = new PrismaClient();

const DEFAULT_SCHOOL_ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const MODULE_TITLE = 'Foundational Python Programming & Problem Solving';

function collectForbiddenMatches(value, currentPath = 'root', matches = []) {
  if (typeof value === 'string') {
    if (/cbse/i.test(value)) {
      matches.push({ path: currentPath, snippet: value.slice(0, 120) });
    }
    return matches;
  }
  if (Array.isArray(value)) {
    value.forEach((item, idx) => collectForbiddenMatches(item, `${currentPath}[${idx}]`, matches));
    return matches;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      // Allow internal API property key `cbseTips`, inspect only its string contents
      if (k === 'description' && typeof v === 'string' && v.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(v);
          collectForbiddenMatches(parsed, `${currentPath}.${k}(json)`, matches);
          continue;
        } catch {}
      }
      collectForbiddenMatches(v, `${currentPath}.${k}`, matches);
    }
  }
  return matches;
}

function validateAndTestCurriculum(moduleData, allUnits) {
  console.log('1. Checking curriculum content for disallowed board strings...');
  const textMatches = [
    ...collectForbiddenMatches(moduleData, 'module'),
    ...collectForbiddenMatches(allUnits, 'units')
  ];
  if (textMatches.length > 0) {
    console.error('Disallowed text matches found:', textMatches);
    throw new Error(`Found ${textMatches.length} forbidden board-label reference(s).`);
  }
  console.log('   OK: Zero disallowed references across all module metadata, theory JSONs, and exercises.');

  console.log('2. Validating unit ordering, exercise schemas, and running python3 test cases...');
  if (allUnits.length !== 14) {
    throw new Error(`Expected 14 units, got ${allUnits.length}`);
  }

  let totalExercises = 0;
  let totalPythonChecks = 0;

  for (let uIdx = 0; uIdx < allUnits.length; uIdx++) {
    const unit = allUnits[uIdx];
    if (unit.unitNumber !== uIdx + 1) {
      throw new Error(`Unit numbering mismatch at index ${uIdx}: ${unit.unitNumber}`);
    }

    const parsedTheory = JSON.parse(unit.description);
    if (!parsedTheory.content || !parsedTheory.steps || !parsedTheory.conceptMindMap || !parsedTheory.animStages) {
      throw new Error(`Unit ${unit.unitNumber} missing structured theory fields.`);
    }

    for (let eIdx = 0; eIdx < unit.exercises.length; eIdx++) {
      const ex = unit.exercises[eIdx];
      totalExercises++;
      const label = `Unit ${unit.unitNumber} Ex ${eIdx + 1} (${ex.exerciseType}: ${ex.title})`;

      if (ex.exerciseType === 'mcq') {
        const tc = ex.testCases;
        if (!Array.isArray(tc.options) || tc.correctOption < 0 || tc.correctOption >= tc.options.length) {
          throw new Error(`${label} has invalid MCQ options/correctOption`);
        }
      } else if (ex.exerciseType === 'assertion_reason') {
        const tc = ex.testCases;
        if (!tc.assertion || !tc.reason || tc.correctOption < 0 || tc.correctOption > 3) {
          throw new Error(`${label} has invalid assertion_reason payload`);
        }
      } else if (ex.exerciseType === 'fill_blank') {
        const tc = ex.testCases;
        const blanks = tc.blanks || [];
        for (const b of blanks) {
          const placeholder = `__BLANK_${b.id}__`;
          if (!tc.codeTemplate.includes(placeholder)) {
            throw new Error(`${label} missing placeholder ${placeholder} in codeTemplate`);
          }
        }
      } else if (ex.exerciseType === 'code_trace') {
        const tc = ex.testCases;
        const cols = (tc.tableHeaders || []).length;
        for (const row of tc.expectedRows || []) {
          if (row.length !== cols) {
            throw new Error(`${label} trace row width ${row.length} != headers ${cols}`);
          }
        }
      } else if (ex.exerciseType === 'case_study') {
        const tc = ex.testCases;
        for (const q of tc.questions || []) {
          if (!Array.isArray(q.options) || q.correctOption < 0 || q.correctOption >= q.options.length) {
            throw new Error(`${label} case_study question ${q.id} invalid`);
          }
        }
      } else if (ex.exerciseType === 'code_debug') {
        const res = spawnSync('python3', ['-c', ex.solutionCode], {
          encoding: 'utf-8',
          timeout: 5000
        });
        if (res.status !== 0 || res.stderr) {
          throw new Error(`${label} debug solutionCode failed execution:\n${res.stderr || res.stdout}`);
        }
        totalPythonChecks++;
      } else if (ex.exerciseType === 'coding' || ex.exerciseType === 'bug_fix') {
        if (!Array.isArray(ex.testCases) || ex.testCases.length === 0) {
          throw new Error(`${label} has no testCases`);
        }
        for (let tcIdx = 0; tcIdx < ex.testCases.length; tcIdx++) {
          const tc = ex.testCases[tcIdx];
          const res = spawnSync('python3', ['-c', ex.solutionCode], {
            input: tc.input || '',
            encoding: 'utf-8',
            timeout: 5000
          });
          if (res.status !== 0) {
            throw new Error(`${label} test #${tcIdx + 1} crashed (exit ${res.status}):\n${res.stderr}`);
          }
          const actual = (res.stdout || '').trim().replace(/\r\n/g, '\n');
          const expected = (tc.expectedOutput || '').trim().replace(/\r\n/g, '\n');
          if (actual !== expected) {
            throw new Error(`${label} test #${tcIdx + 1} output mismatch!\nInput: ${JSON.stringify(tc.input)}\nExpected:\n${expected}\nActual:\n${actual}`);
          }
          totalPythonChecks++;
        }
      } else {
        throw new Error(`${label} unknown exerciseType: ${ex.exerciseType}`);
      }
    }
  }

  console.log(`   OK: Validated ${allUnits.length} units, ${totalExercises} exercises, and ${totalPythonChecks} live python3 executions.`);
  return { totalExercises };
}

async function seedComprehensivePythonModule() {
  const allUnits = [...unitsPart1, ...unitsPart2, ...unitsPart3];

  const moduleMeta = {
    schoolId: DEFAULT_SCHOOL_ID,
    title: MODULE_TITLE,
    titleHindi: 'पायथन प्रोग्रामिंग और समस्या-समाधान की नींव',
    description: 'Comprehensive structured Python curriculum spanning problem-solving methodology, language fundamentals, operators, I/O, debugging, conditionals, loops, strings, lists, tuples, dictionaries, and standard library modules (math, random, statistics) with interactive visual theory, dry-run tracing, debugging, and hands-on coding labs.',
    language: 'python',
    boardAligned: 'Standard',
    classLevel: 11,
    isPublished: true,
    academicYearId: null,
    pedagogyConfig: {
      masteryThreshold: 80,
      stage1PreLab: true,
      assessmentTypes: ['coding', 'code_trace', 'code_debug', 'assertion_reason', 'fill_blank', 'mcq', 'case_study'],
      track: 'Foundational Python'
    }
  };

  const { totalExercises } = validateAndTestCurriculum(moduleMeta, allUnits);

  const school = await prisma.school.findUnique({ where: { id: DEFAULT_SCHOOL_ID } });
  if (!school) {
    throw new Error(`Target school ${DEFAULT_SCHOOL_ID} not found in database.`);
  }

  let mod = await prisma.trainingModule.findFirst({
    where: { schoolId: DEFAULT_SCHOOL_ID, title: MODULE_TITLE }
  });

  if (!mod) {
    mod = await prisma.trainingModule.create({
      data: {
        ...moduleMeta,
        totalUnits: allUnits.length,
        totalExercises
      }
    });
    console.log(`3. Created new TrainingModule "${mod.title}" (${mod.id})`);
  } else {
    mod = await prisma.trainingModule.update({
      where: { id: mod.id },
      data: {
        ...moduleMeta,
        totalUnits: allUnits.length,
        totalExercises
      }
    });
    console.log(`3. Updated existing TrainingModule "${mod.title}" (${mod.id})`);
  }

  // Remove any obsolete units beyond unitNumber 1..14 if re-seeded cleanly
  await prisma.trainingUnit.deleteMany({
    where: {
      moduleId: mod.id,
      unitNumber: { gt: allUnits.length }
    }
  });

  for (const unitData of allUnits) {
    let unitRecord = await prisma.trainingUnit.findFirst({
      where: { moduleId: mod.id, unitNumber: unitData.unitNumber },
      include: { exercises: { orderBy: { sequenceOrder: 'asc' } } }
    });

    const unitPayload = {
      moduleId: mod.id,
      unitNumber: unitData.unitNumber,
      title: unitData.title,
      description: unitData.description,
      expectedHours: unitData.expectedHours || 2.0,
      unlockThreshold: unitData.unlockThreshold ?? 80,
      sequenceOrder: unitData.unitNumber
    };

    if (!unitRecord) {
      unitRecord = await prisma.trainingUnit.create({ data: unitPayload });
    } else {
      unitRecord = await prisma.trainingUnit.update({
        where: { id: unitRecord.id },
        data: unitPayload
      });
    }

    const existingExercises = await prisma.trainingExercise.findMany({
      where: { unitId: unitRecord.id },
      orderBy: { sequenceOrder: 'asc' }
    });

    for (let idx = 0; idx < unitData.exercises.length; idx++) {
      const ex = unitData.exercises[idx];
      const exPayload = {
        unitId: unitRecord.id,
        title: ex.title,
        description: ex.description,
        difficulty: ex.difficulty || 'beginner',
        scaffoldLevel: ex.scaffoldLevel || 'guided',
        exerciseType: ex.exerciseType || 'coding',
        bloomsLevel: ex.bloomsLevel || 'apply',
        learningObjective: ex.learningObjective || '',
        isReviewExercise: Boolean(ex.isReviewExercise),
        starterCode: ex.starterCode || '',
        solutionCode: ex.solutionCode || '',
        testCases: ex.testCases,
        hints: ex.hints || [],
        timeLimit: ex.timeLimit || 300,
        sequenceOrder: idx + 1,
        xpReward: ex.xpReward || 20
      };

      const match = existingExercises.find(e => e.sequenceOrder === idx + 1) || existingExercises[idx];
      if (match) {
        await prisma.trainingExercise.update({
          where: { id: match.id },
          data: exPayload
        });
      } else {
        await prisma.trainingExercise.create({ data: exPayload });
      }
    }

    if (existingExercises.length > unitData.exercises.length) {
      const extraIds = existingExercises
        .slice(unitData.exercises.length)
        .map(e => e.id);
      await prisma.trainingExercise.deleteMany({
        where: { id: { in: extraIds } }
      });
    }

    console.log(`   Synced Unit ${unitData.unitNumber}: ${unitData.title} (${unitData.exercises.length} exercises)`);
  }

  console.log(`\nSeed complete! Module ID: ${mod.id}, Units: ${allUnits.length}, Total Exercises: ${totalExercises}`);
}

seedComprehensivePythonModule()
  .catch((err) => {
    console.error('\nSeed aborted with error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
