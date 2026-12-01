import { guessRole, parseRoleOverrides, RELATION_ROLES, RELATION_ROLES_KEY, relationProperties } from '../../graph/relationRoles.ts';
import type { RelationProperty, RelationRole } from '../../graph/relationRoles.ts';
import type { RawLink } from '../../graph/types.ts';
import { byId } from '../dom.ts';

const ROLE_TEXT: Record<RelationRole, string> = {
  none: '일반 relation',
  parent: '하위 항목: 상위 항목을 가리킴',
  child: '하위 항목: 하위 항목을 가리킴',
  blockedBy: '종속성: 막는 일을 가리킴',
  blocking: '종속성: 막히는 일을 가리킴',
};

interface RelationRolesDeps {
  demo: boolean;
  notice: HTMLElement;
  onChange: () => void;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 필터 패널 "고급"의 "relation 속성 역할"(F-55): 저장된 연결에 나온 relation 속성마다 역할을 고른다.
 * 처음에는 이름으로 짐작하고(Parent item·Sub-item·Blocked by·Blocking 등), 바꾼 것만 이 브라우저에 기억한다(예시 모드는 기억하지 않는다).
 * 이름으로 짐작한 값과 같게 고르면 바꾼 값을 지운다(나중에 짐작 규칙이 좋아지면 따라가게)
 */
export function setupRelationRoles({ demo, notice, onChange }: RelationRolesDeps) {
  const list = byId('relation-role-list');
  let overrides: Record<string, RelationRole> = {};
  let links: readonly RawLink[] = [];
  let found: RelationProperty[] = [];
  let shownKey = '';
  // 이 화면이 저장한 값(저장소 변경 알림으로 되돌아오면 무시한다. 빨리 여러 번 바꿀 때 옛 값으로 돌아가지 않게)
  const written = new Set<string>();

  function render(): void {
    // 색인 중 2초마다 불려도 목록이 그대로면 다시 그리지 않는다(고르는 중인 칸의 초점이 사라지지 않게)
    const key = JSON.stringify(found);
    if (key === shownKey) return;
    shownKey = key;
    if (found.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'hint';
      empty.textContent = 'relation 속성으로 이어진 페이지가 아직 없어요';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(
      ...found.map(({ property, links: count, role }) => {
        const li = document.createElement('li');
        const label = document.createElement('label');
        const select = document.createElement('select');
        select.dataset.property = property;
        for (const option of RELATION_ROLES) select.append(new Option(ROLE_TEXT[option], option, false, option === role));
        select.addEventListener('change', () => setRole(property, select.value as RelationRole));
        label.append(`${property} (${count}개) `, select);
        li.append(label);
        return li;
      }),
    );
  }

  function setRole(property: string, role: RelationRole): void {
    const next = { ...overrides };
    if (role === guessRole(property)) delete next[property];
    else next[property] = role;
    overrides = next;
    found = relationProperties(links, overrides);
    render();
    // 목록을 다시 그려 방금 고른 칸이 사라졌다: 같은 속성의 칸으로 초점을 돌려준다(역할이 생기면 위로 옮겨 간다)
    [...list.querySelectorAll('select')].find((select) => select.dataset.property === property)?.focus();
    if (!demo) written.add(JSON.stringify(overrides));
    if (!demo) chrome.storage.local.set({ [RELATION_ROLES_KEY]: overrides }).catch((error: unknown) => (notice.textContent = `relation 속성 역할을 기억하지 못했어요: ${message(error)}`));
    onChange();
  }

  if (!demo) {
    chrome.storage.onChanged.addListener((changes, area) => {
      const change = changes[RELATION_ROLES_KEY];
      if (area !== 'local' || !change) return;
      const next = parseRoleOverrides(change.newValue);
      // 이 화면이 저장한 값이 되돌아온 것이면 그대로 둔다
      const key = JSON.stringify(next);
      if (written.delete(key) || key === JSON.stringify(overrides)) return;
      overrides = next;
      found = relationProperties(links, overrides);
      render();
      onChange();
    });
  }

  return {
    roles: (): Readonly<Record<string, RelationRole>> => overrides,
    /** 새 데이터를 받았을 때 찾은 속성 목록을 고친다 */
    setLinks(next: readonly RawLink[]): void {
      links = next;
      found = relationProperties(links, overrides);
      render();
    },
    async init(): Promise<void> {
      if (demo) return;
      try {
        overrides = parseRoleOverrides((await chrome.storage.local.get(RELATION_ROLES_KEY))[RELATION_ROLES_KEY]);
        found = relationProperties(links, overrides);
        render();
        // 읽는 동안 이미 그린 그래프가 있으면 바꾼 역할로 다시 만든다
        if (Object.keys(overrides).length > 0) onChange();
      } catch (error) {
        notice.textContent = `relation 속성 역할을 읽지 못했어요: ${message(error)}`;
      }
    },
  };
}
