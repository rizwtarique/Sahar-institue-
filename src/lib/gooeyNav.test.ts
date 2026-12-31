import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGooeyParticles, getActiveNavIndex } from './gooeyNav';

const SAMPLE_ITEMS = [
  { label: 'Courses', href: '/courses' },
  { label: 'Faculty', href: '/faculty' },
  { label: 'Results', href: '/results' },
  { label: 'Success', href: '/success-stories' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Contact', href: '/contact' },
];

test('getActiveNavIndex resolves nested course paths, query strings, and unmatched root safely', () => {
  assert.equal(getActiveNavIndex('/', SAMPLE_ITEMS), -1);
  assert.equal(getActiveNavIndex('/courses', SAMPLE_ITEMS), 0);
  assert.equal(getActiveNavIndex('/courses/jee', SAMPLE_ITEMS), 0);
  assert.equal(getActiveNavIndex('/courses/neet', SAMPLE_ITEMS), 0);
  assert.equal(getActiveNavIndex('/faculty', SAMPLE_ITEMS), 1);
  assert.equal(getActiveNavIndex('/faculty#staff-contact', SAMPLE_ITEMS), 1);
  assert.equal(getActiveNavIndex('/results?student=2a950889', SAMPLE_ITEMS), 2);
  assert.equal(getActiveNavIndex('/admissions', SAMPLE_ITEMS), -1);
});

test('generateGooeyParticles generates bounded vectors, valid color indices, and positive durations', () => {
  let seed = 0.25;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const particles = generateGooeyParticles({
    particleCount: 15,
    particleDistances: [72, 10],
    particleR: 100,
    animationTime: 600,
    timeVariance: 300,
    colorCount: 4,
    rng: deterministicRng,
  });

  assert.equal(particles.length, 15);
  for (const p of particles) {
    assert.ok(Number.isFinite(p.startX) && Number.isFinite(p.startY));
    assert.ok(Number.isFinite(p.endX) && Number.isFinite(p.endY));
    assert.ok(p.time >= 240);
    assert.ok(p.scale > 0.7 && p.scale < 1.3);
    assert.ok(p.colorIndex >= 0 && p.colorIndex < 4);
  }
  assert.equal(
    generateGooeyParticles({
      particleCount: 0,
      particleDistances: [72, 10],
      particleR: 100,
      animationTime: 600,
      timeVariance: 300,
      colorCount: 4,
    }).length,
    0,
  );
});
