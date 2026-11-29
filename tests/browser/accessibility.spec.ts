import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('axe detects an intentionally unlabeled control', async ({ page }) => {
  await page.setContent('<!doctype html><html lang="en"><head><title>Controlled accessibility fixture</title></head><body><main><h1>Fixture</h1><input></main></body></html>');
  const result = await new AxeBuilder({ page }).withRules(['label']).analyze();
  expect(result.violations.map(row => row.id)).toContain('label');
});
test('course memory controls meet automated accessibility checks at desktop and phone widths', async ({ page, request }) => {
  const courses = (await (await request.get('/api/courses')).json()).courses;
  await page.goto(`/study?course=${courses[0].id}`);
  await page.getByText('What Study Buddy remembers', { exact: true }).click();
  await expect(page.getByLabel('Study goal for this course')).toHaveValue('');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const result = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(result.violations.map(row => ({ id: row.id, impact: row.impact, targets: row.nodes.map(node => node.target) }))).toEqual([]);
  }
});
