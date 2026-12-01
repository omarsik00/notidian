import { DATABASE_PARENTS_KEY, DB_NODES_KEY } from '../../graph/databases.ts';
import { HIERARCHY_KEY } from '../../graph/structural.ts';
import type { DatabasePlace } from '../../graph/databases.ts';
import { foundTagProperties, TAG_NODES_KEY, TAG_PROPS_KEY, tagChoiceKey, tagOn } from '../../graph/tags.ts';
import type { TagChoice } from '../../graph/tags.ts';
import type { RelationRole } from '../../graph/relationRoles.ts';
import type { PageRecord, RawLink } from '../../graph/types.ts';
import { byId } from '../dom.ts';
import { setupRelationRoles } from './relationRolesPanel.ts';

type Places = Readonly<Record<string, DatabasePlace>>;

interface GroupNodeControlsDeps {
  demo: boolean;
  notice: HTMLElement;
  /** 켜고 끄기·속성 선택이 바뀌어 그래프와 색 그룹을 다시 만들어야 할 때 */
  onChange: () => void;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 필터 패널 "레이어"의 하위 페이지 선(F-12)·DB 점(F-52)·태그 점(F-48) 스위치(처음엔 켜짐, F-63)와 "보기"의 "태그로 쓸 속성"(F-49)·"relation 속성 역할"(F-55, relationRolesPanel) 목록. 모두 이 브라우저에 기억한다(예시 모드는 기억하지 않는다).
 * DB 상위 페이지·주소(F-53)는 지도를 다 만든 뒤 서비스 워커가 저장하면 따라가 다시 그린다(DB 이름과 한 번에 저장된다).
 * shortcut: 다른 Notidian 화면에서 바꾼 스위치·속성 선택은 다시 열 때 반영된다(색 그룹처럼 바로 따라가지 않는다)
 */
export function setupGroupNodeControls({ demo, notice, onChange }: GroupNodeControlsDeps) {
  const box = byId<HTMLInputElement>('tag-nodes');
  const dbBox = byId<HTMLInputElement>('db-nodes');
  // 하위 페이지 선은 main.ts가 바뀔 때 다시 그리고, 여기서는 기억·되살리기만 한다
  const hierarchyBox = byId<HTMLInputElement>('hierarchy');
  let places: Places = {};
  const list = byId('tag-prop-list');
  const relationRoles = setupRelationRoles({ demo, notice, onChange });
  let choice: Record<string, boolean> = {};
  let found: ReturnType<typeof foundTagProperties> = [];
  let shownKey = '';

  const save = (values: Record<string, unknown>): void => {
    if (demo) return;
    chrome.storage.local.set(values).catch((error: unknown) => (notice.textContent = `보기 설정을 기억하지 못했어요: ${message(error)}`));
  };

  function render(): void {
    // 색인 중 2초마다 불려도 목록이 그대로면 다시 그리지 않는다(누르는 중인 칸의 초점이 사라지지 않게)
    const key = JSON.stringify([found, choice]);
    if (key === shownKey) return;
    shownKey = key;
    if (found.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'hint';
      empty.textContent = '다중 선택·선택 속성이 있는 페이지가 아직 없어요';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(
      ...found.map(({ property, type, pages }) => {
        const li = document.createElement('li');
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = tagOn({ property, type }, choice);
        input.addEventListener('change', () => {
          choice = { ...choice, [tagChoiceKey({ property, type })]: input.checked };
          save({ [TAG_PROPS_KEY]: choice });
          onChange();
        });
        label.append(input, `${property} (${type === 'select' ? '선택' : '다중 선택'} · ${pages}개)`);
        li.append(label);
        return li;
      }),
    );
  }

  // 화면을 연 직후 저장값을 읽기 전에 사용자가 누른 스위치는 읽어 온 옛 값으로 덮지 않는다
  const touched = new Set<HTMLInputElement>();
  for (const input of [box, dbBox, hierarchyBox]) input.addEventListener('change', () => touched.add(input));
  box.addEventListener('change', () => {
    save({ [TAG_NODES_KEY]: box.checked });
    onChange();
  });
  dbBox.addEventListener('change', () => {
    save({ [DB_NODES_KEY]: dbBox.checked });
    onChange();
  });
  hierarchyBox.addEventListener('change', () => save({ [HIERARCHY_KEY]: hierarchyBox.checked }));
  if (!demo) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      // "저장된 데이터 지우기"로 지워졌으면 열린 화면도 기본값(켜짐)으로 돌아간다(옛 선택을 다시 저장하지 않게)
      const cleared = [TAG_NODES_KEY, TAG_PROPS_KEY, DB_NODES_KEY, HIERARCHY_KEY].filter((key) => changes[key] && changes[key].newValue === undefined);
      if (cleared.length > 0) {
        if (cleared.includes(TAG_NODES_KEY)) box.checked = true;
        if (cleared.includes(DB_NODES_KEY)) dbBox.checked = true;
        if (cleared.includes(HIERARCHY_KEY)) hierarchyBox.checked = true;
        if (cleared.includes(TAG_PROPS_KEY)) choice = {};
        render();
        onChange();
      }
      const change = changes[DATABASE_PARENTS_KEY];
      if (!change) return;
      places = (change.newValue as Places | undefined) ?? {};
      // 이름도 함께 바뀌었으면 색 담당이 이름을 받은 뒤 `databaseNamesChanged`로 다시 그린다(여기서 그리면 옛 이름이 남는다)
      if (dbBox.checked && !changes.databaseNames) onChange();
    });
  }

  return {
    tags: (): { show: boolean; choice: TagChoice } => ({ show: box.checked, choice }),
    showDatabases: (): boolean => dbBox.checked,
    /** 색 담당이 새 DB 이름을 받았을 때. DB 점 이름표가 바뀌므로 점을 켰으면 다시 그린다 */
    databaseNamesChanged(): void {
      if (dbBox.checked) onChange();
    },
    places: (): Places => places,
    /** 예시 데이터의 DB 위치 */
    setPlaces(next: Places): void {
      places = next;
    },
    choice: (): TagChoice => choice,
    /** relation 속성 역할 바꾸기(하위 항목·종속성, F-55) */
    roles: (): Readonly<Record<string, RelationRole>> => relationRoles.roles(),
    /** 새 데이터를 받았을 때 찾은 태그 속성·relation 속성 목록을 고친다 */
    setData(pages: readonly PageRecord[], links: readonly RawLink[]): void {
      found = foundTagProperties(pages);
      render();
      relationRoles.setLinks(links);
    },
    async init(): Promise<void> {
      if (demo) return;
      await relationRoles.init();
      try {
        const saved = await chrome.storage.local.get([TAG_NODES_KEY, TAG_PROPS_KEY, DB_NODES_KEY, DATABASE_PARENTS_KEY, HIERARCHY_KEY]);
        // 처음 쓰는 사람(저장값 없음)은 모두 켜진 채로 본다(F-63). 끈 적이 있으면 그 선택을 따른다
        if (!touched.has(box)) box.checked = saved[TAG_NODES_KEY] !== false;
        if (!touched.has(dbBox)) dbBox.checked = saved[DB_NODES_KEY] !== false;
        if (!touched.has(hierarchyBox)) hierarchyBox.checked = saved[HIERARCHY_KEY] !== false;
        places = (saved[DATABASE_PARENTS_KEY] as Places | undefined) ?? {};
        const props = saved[TAG_PROPS_KEY];
        if (props && typeof props === 'object') choice = Object.fromEntries(Object.entries(props).filter(([, on]) => typeof on === 'boolean')) as Record<string, boolean>;
        render();
        // 읽는 동안 색인 진행으로 기본값(켜짐) 그래프를 이미 그렸을 수 있어, 기본값과 다르면 다시 만든다
        if (!box.checked || !dbBox.checked || !hierarchyBox.checked || Object.keys(choice).length > 0) onChange();
      } catch (error) {
        notice.textContent = `보기 설정을 읽지 못했어요: ${message(error)}`;
      }
    },
  };
}
