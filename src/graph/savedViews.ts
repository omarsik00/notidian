// 보기 저장(C3): 이름을 붙인 보기 옵션 묶음. 이 브라우저(chrome.storage.local)에 기억하고, "저장된 데이터 지우기"로 지운다

export const SAVED_VIEWS_KEY = 'savedViews';
export const MAX_SAVED_VIEWS = 20;
export const MAX_VIEW_NAME = 40;

export interface SavedView {
  name: string;
  /** 보기 옵션 칸 ID → 켜짐(버튼·체크 상자) 또는 고른 값(선택 칸) */
  controls: Record<string, boolean | string>;
  /** 색 그룹(colorGroups와 같은 모양, 불러올 때 colorGroups가 다시 검사한다) */
  groups: unknown[];
  /** 주변만 보기의 중심 페이지(주변만 보기를 켰을 때만) */
  center?: string;
}

const cleanName = (name: unknown): string => (typeof name === 'string' ? name.trim().slice(0, MAX_VIEW_NAME) : '');

/** 저장된 값을 검사한다. 모양이 틀린 보기는 버리고, 같은 이름은 처음 것만 남긴다 */
export function parseSavedViews(raw: unknown): SavedView[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const views: SavedView[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const { name, controls, groups, center } = item as Record<string, unknown>;
    const clean = cleanName(name);
    if (clean === '' || seen.has(clean) || typeof controls !== 'object' || controls === null) continue;
    seen.add(clean);
    const kept = Object.fromEntries(Object.entries(controls).filter((entry): entry is [string, boolean | string] => typeof entry[1] === 'boolean' || typeof entry[1] === 'string'));
    views.push({ name: clean, controls: kept, groups: Array.isArray(groups) ? groups : [], ...(typeof center === 'string' ? { center } : {}) });
    if (views.length === MAX_SAVED_VIEWS) break;
  }
  return views;
}

/** 같은 이름이면 그 자리에서 덮어쓰고, 아니면 끝에 넣는다(가득 찼으면 넣지 않는다) */
export function upsertView(views: readonly SavedView[], view: SavedView): { views: SavedView[]; replaced: boolean; full: boolean } {
  const named = { ...view, name: cleanName(view.name) };
  const index = views.findIndex((item) => item.name === named.name);
  if (index >= 0) return { views: views.map((item, i) => (i === index ? named : item)), replaced: true, full: false };
  if (views.length >= MAX_SAVED_VIEWS) return { views: [...views], replaced: false, full: true };
  return { views: [...views, named], replaced: false, full: false };
}

export const removeView = (views: readonly SavedView[], name: string): SavedView[] => views.filter((view) => view.name !== name);
