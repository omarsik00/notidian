/**
 * 확장 밖으로 나가는 도움 링크(F-64). 새 탭으로 열기만 하고 확장이 따로 요청을 보내지 않는다.
 * 주소에 붙이는 것은 버그 신고의 확장 버전뿐이다(노션 내용·토큰은 넣지 않는다)
 */
const REPO = 'https://github.com/sikomar00/notidian';

export const LINKS = {
  source: REPO,
  /** 버그 신고·기능 제안 양식을 고르는 곳 */
  feedback: `${REPO}/issues/new/choose`,
  feature: `${REPO}/issues/new?template=feature_request.yml`,
  donate: 'https://buymeacoffee.com/ys_doing1',
} as const;

/** 버그 신고 양식. "Notidian 버전" 칸을 미리 채운다 */
export function bugReportUrl(version: string): string {
  const url = new URL(`${REPO}/issues/new`);
  url.searchParams.set('template', 'bug_report.yml');
  url.searchParams.set('version', version);
  return url.toString();
}
