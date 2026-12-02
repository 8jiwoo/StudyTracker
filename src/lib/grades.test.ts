import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeFor, moduleStats, neededFor, projectedGpa } from './grades.ts';
import type { Assessment, Module } from '../types.ts';

const a = (weight: number, score: number | null, outOf = 100): Assessment => ({ id: String(Math.random()), name: 'x', type: 'test', weight, score, outOf, due: null });
const mod = (credits: number, assessments: Assessment[]): Module => ({ id: 'm', code: 'C1', name: 'M', credits, color: '#000', subjectId: null, assessments });

test('grade bands', () => {
  assert.equal(gradeFor(80).grade, 'A');
  assert.equal(gradeFor(79.9).grade, 'B+');
  assert.equal(gradeFor(54).grade, 'C');
  assert.equal(gradeFor(39).grade, 'F');
});

test('module stats weight scores by component', () => {
  // 30% test scored 40/50 (80%), 20% quiz 15/20 (75%), 50% exam ungraded
  const m = mod(4, [a(30, 40, 50), a(20, 15, 20), a(50, null)]);
  const s = moduleStats(m);
  assert.equal(s.totalWeight, 100);
  assert.equal(s.gradedWeight, 50);
  assert.equal(s.earned, 39); // 24 + 15
  assert.equal(s.current, 78);
  // Needs (80 - 39) / 50 = 82% on the exam for an A
  assert.equal(neededFor(m, 80), 82);
});

test('nothing graded / everything graded', () => {
  assert.equal(moduleStats(mod(4, [a(100, null)])).current, null);
  assert.equal(neededFor(mod(4, [a(100, 90)]), 80), null);
});

test('GPA is credit weighted and skips ungraded modules', () => {
  const gpa = projectedGpa([mod(4, [a(100, 85)]), mod(2, [a(100, 62)]), mod(6, [a(100, null)])]);
  assert.equal(gpa.credits, 6);
  assert.ok(Math.abs(gpa.gpa! - (4 * 4 + 3 * 2) / 6) < 1e-9);
});

test('letter-grade GPA and the GPA needed to hit a cumulative target', async () => {
  const { gpaOf, neededSemGpa } = await import('./grades.ts');
  const past = gpaOf([
    { credits: 4, grade: 'A' },
    { credits: 4, grade: 'B' },
    { credits: 2, grade: 'F' },
    { credits: 0, grade: 'A' },
  ]);
  assert.equal(past.credits, 10);
  assert.equal(past.gpa, (16 + 12) / 10);
  // 10 past credits at 2.8; 20 credits this sem; target 3.5 → (3.5*30 - 28) / 20 = 3.85
  assert.ok(Math.abs(neededSemGpa(past.points, past.credits, 20, 3.5)! - 3.85) < 1e-9);
  assert.equal(neededSemGpa(28, 10, 0, 3.5), null);
});
