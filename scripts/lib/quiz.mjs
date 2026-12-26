// Knowledge checks in workshops/quizzes/<lang>/: each question is a level-2 heading,
// "## Q1. …", followed by its options, "- **A.** …" to "- **D.** …", and a <details> block
// whose answer starts with the letter in bold, "**B.** …". Lines in fenced code blocks are
// not read. The English and Japanese sets must have the same questions and answers.

const QUESTION = /^## Q(\d+)\.\s+\S/;
const HEADING = /^#{1,6}\s/;
const OPTION = /^- \*\*([A-Z])\.\*\*\s+\S/;
const ANSWER = /^\*\*([A-Z])\.\*\*(?:\s|$)/;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const OPTIONS = 'ABCD';

/**
 * Parses a knowledge check. Returns its questions ({ number, line, options, answer }) and
 * the problems found, each with a 1-based line number (0 for the whole file).
 */
export function parseQuiz(source) {
  const lines = source.split(/\r?\n/);
  const questions = [];
  const problems = [];
  let fence = null;
  let current = null;

  lines.forEach((text, index) => {
    const line = index + 1;
    if (fence) {
      if (closesFence(text, fence)) fence = null;
      return;
    }
    const open = FENCE_OPEN.exec(text);
    if (open) {
      fence = open[1];
      return;
    }
    const question = QUESTION.exec(text);
    if (question) {
      current = { number: Number(question[1]), line, options: [], answers: [], details: 'none' };
      questions.push(current);
      return;
    }
    if (HEADING.test(text)) {
      current = null;
      return;
    }
    if (!current) return;
    const option = OPTION.exec(text);
    if (option) {
      if (current.details !== 'none') problems.push({ line, message: `Q${current.number}: option ${option[1]} comes after the answer` });
      else current.options.push(option[1]);
      return;
    }
    if (/^<details>/.test(text.trim())) {
      if (current.details !== 'none') problems.push({ line, message: `Q${current.number}: a second <details> block` });
      current.details = 'open';
      return;
    }
    if (/^<\/details>/.test(text.trim())) {
      if (current.details === 'open') current.details = 'closed';
      return;
    }
    const answer = ANSWER.exec(text);
    if (!answer) return;
    if (current.details === 'open') current.answers.push({ letter: answer[1], line });
    else problems.push({ line, message: `Q${current.number}: the answer ${answer[1]} is outside its <details> block, where everyone sees it` });
  });

  questions.forEach((q, i) => {
    if (q.number !== i + 1) problems.push({ line: q.line, message: `Q${q.number} should be Q${i + 1}: number the questions from 1, in order` });
    const letters = q.options.join('');
    if (letters !== OPTIONS) problems.push({ line: q.line, message: `Q${q.number} has the options ${letters === '' ? '(none)' : letters.split('').join(', ')}; it needs A, B, C and D, in this order` });
    if (q.details === 'none') problems.push({ line: q.line, message: `Q${q.number} has no <details> block with its answer` });
    else if (q.details === 'open') problems.push({ line: q.line, message: `Q${q.number}: its <details> block is not closed` });
    if (q.answers.length === 0 && q.details !== 'none') problems.push({ line: q.line, message: `Q${q.number} has no answer: start the answer in its <details> block with the letter in bold, such as **B.**` });
    if (q.answers.length > 1) problems.push({ line: q.answers[1].line, message: `Q${q.number} has ${q.answers.length} answers; it needs exactly one` });
    if (q.answers.length === 1 && !q.options.includes(q.answers[0].letter)) problems.push({ line: q.answers[0].line, message: `Q${q.number}: the answer ${q.answers[0].letter} is not one of its options` });
  });

  return {
    questions: questions.map((q) => ({ number: q.number, line: q.line, options: q.options, answer: q.answers.length === 1 ? q.answers[0].letter : null })),
    problems,
  };
}

/** Compares the parsed English and Japanese versions of a knowledge check. Returns messages. */
export function compareQuizzes(en, ja) {
  const messages = [];
  if (en.questions.length !== ja.questions.length) {
    messages.push(`en has ${en.questions.length} questions, ja ${ja.questions.length}`);
  }
  const count = Math.min(en.questions.length, ja.questions.length);
  for (let i = 0; i < count; i++) {
    const a = en.questions[i];
    const b = ja.questions[i];
    if (a.answer !== b.answer) messages.push(`Q${i + 1}: the answer is ${a.answer ?? '(none)'} in en and ${b.answer ?? '(none)'} in ja`);
  }
  return messages;
}

function closesFence(text, fence) {
  const match = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(text);
  return match !== null && match[1][0] === fence[0] && match[1].length >= fence.length;
}
