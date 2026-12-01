import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bugReportUrl, LINKS } from '../src/extension/links.ts';

test('버그 신고 주소: 이슈 양식과 확장 버전만 붙인다(노션 내용·토큰은 넣을 자리가 없다)(F-64)', () => {
  const url = new URL(bugReportUrl('0.2.0'));
  assert.equal(url.origin + url.pathname, 'https://github.com/sikomar00/notidian/issues/new');
  assert.deepEqual([...url.searchParams.keys()].sort(), ['template', 'version']);
  assert.equal(url.searchParams.get('template'), 'bug_report.yml');
  assert.equal(url.searchParams.get('version'), '0.2.0');
});

test('바깥 링크는 GitHub 저장소와 Buy Me a Coffee 두 곳뿐(F-64)', () => {
  const hosts = new Set(Object.values(LINKS).map((link) => new URL(link).host));
  assert.deepEqual([...hosts].sort(), ['buymeacoffee.com', 'github.com']);
  assert.ok(LINKS.feature.endsWith('/issues/new?template=feature_request.yml'));
  assert.ok(LINKS.feedback.endsWith('/issues/new/choose'));
});
