import type { PageRecord } from '../../graph/types.ts';
import { DATABASE_PARENTS_KEY } from '../../graph/databases.ts';
import type { DatabasePlace } from '../../graph/databases.ts';
import { fetchDataSourceInfo } from '../../notion/endpoints.ts';
import type { Requester } from '../../notion/endpoints.ts';

// DB 이름을 읽을 권한이 없거나(403·404) 이름이 비어 있으면 이 이름으로 둔다
export const UNNAMED_DATABASE = '이름 없는 DB';
// 한 번에 묻는 DB 수. DB가 아주 많아도 지도 완성 뒤 요청이 끝없이 이어지지 않게 하고, 나머지는 다음 완성 때 묻는다
const PER_RUN = 20;

/** 색인에 나온 DB 중 아직 이름을 모르는 것들(처음 나온 순서). */
export function unknownDatabases(pages: readonly PageRecord[], known: Readonly<Record<string, string>>): string[] {
  return [...new Set(pages.flatMap((page) => (page.databaseId ? [page.databaseId] : [])))].filter((id) => !(id in known));
}

/**
 * 지도를 다 만든 뒤 처음 보는 DB의 이름과 상위 페이지·주소(F-53)를 Notion에 물어 저장한다(DB별 색의 범례·DB 점). DB마다 읽기 요청 1번.
 * 이름만 알고 상위 페이지를 모르는 DB(이 기능 전에 이름을 받은 DB)도 한 번 다시 묻는다. 권한이 없으면 빈 값으로 두어 다시 묻지 않는다.
 * 이름 저장 순서가 곧 색 순서라, 이미 아는 DB 뒤에 붙인다(기존 DB의 색이 바뀌지 않게).
 * 일시 오류(5xx 등)나 토큰 문제면 그때까지 받은 것은 저장하고 오류를 올린다(못 받은 DB는 다음 완성 때 다시 묻는다).
 * 이름과 상위 페이지는 한 번에 저장해 그래프 화면이 한 번의 변경 알림으로 둘 다 받게 한다.
 */
export async function learnDatabaseNames(request: Requester, pages: readonly PageRecord[]): Promise<void> {
  const saved = await chrome.storage.local.get(['databaseNames', DATABASE_PARENTS_KEY]);
  const known: Record<string, string> = { ...((saved.databaseNames as Record<string, string> | undefined) ?? {}) };
  const places: Record<string, DatabasePlace> = { ...((saved[DATABASE_PARENTS_KEY] as Record<string, DatabasePlace> | undefined) ?? {}) };
  // 이름을 모르는 DB(범례·색이 없는 것)를 먼저, 상위 페이지만 모르는 DB(업데이트 뒤 한 번 다시 묻기)는 그 뒤에 묻는다
  const all = unknownDatabases(pages, {});
  const missing = [...all.filter((id) => !(id in known)), ...all.filter((id) => id in known && !(id in places))].slice(0, PER_RUN);
  if (missing.length === 0) return;
  try {
    for (const id of missing) {
      const info = await fetchDataSourceInfo(request, id);
      known[id] = info?.title ?? known[id] ?? UNNAMED_DATABASE;
      places[id] = { ...(info?.parentPageId ? { parentPageId: info.parentPageId } : {}), ...(info?.url ? { url: info.url } : {}) };
    }
  } finally {
    await chrome.storage.local.set({ databaseNames: known, [DATABASE_PARENTS_KEY]: places });
  }
}
