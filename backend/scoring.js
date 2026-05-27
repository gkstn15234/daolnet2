const { QUESTIONS, GRADES } = require('./questions');

function scoreAnswers(answers) {
  // answers: { q1_unsecured_debt: 'u3', ... }
  const breakdown = [];
  let total = 0;
  let maxTotal = 0;
  const disqualifyReasons = [];
  const selected = {};

  for (const q of QUESTIONS) {
    const chosen = answers[q.id];
    const opt = q.options.find(o => o.value === chosen);
    if (!opt) {
      // 미답변 - 참고용 질문(scoring=false)은 스킵, 그 외는 에러
      if (q.scoring === false) continue;
      const err = new Error('MISSING_ANSWER');
      err.questionId = q.id;
      throw err;
    }
    selected[q.id] = { value: opt.value, text: opt.text, score: opt.score || 0 };
    if (q.scoring !== false) {
      total += opt.score || 0;
      maxTotal += Math.max(...q.options.filter(o => !o.disqualify).map(o => o.score || 0));
      breakdown.push({ id: q.id, label: q.label, answer: opt.text, score: opt.score || 0 });
    }
    if (opt.disqualify) disqualifyReasons.push(opt.disqualify);
  }

  // 정규화 (점수 합계를 100점 기준으로 — 이미 100점 설계지만 방어적으로)
  const normalized = Math.round((total / maxTotal) * 100);

  let gradeInfo;
  if (disqualifyReasons.length > 0) {
    gradeInfo = {
      grade: 'F',
      label: '자격 요건 미충족',
      message: '현재 선택하신 조건으로는 개인회생 진행이 어렵습니다. 다른 절차 검토를 위해 전문가 상담이 필요합니다.',
      reasons: disqualifyReasons,
    };
  } else {
    const g = GRADES.find(g => normalized >= g.min) || GRADES[GRADES.length - 1];
    gradeInfo = { grade: g.grade, label: g.label, message: g.message, reasons: [] };
  }

  return {
    total,
    normalized,
    grade: gradeInfo.grade,
    gradeLabel: gradeInfo.label,
    message: gradeInfo.message,
    disqualifyReasons: gradeInfo.reasons,
    breakdown,
    selected,
  };
}

module.exports = { scoreAnswers };
