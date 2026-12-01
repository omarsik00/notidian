import { GROUPS_KEY } from '../../graph/colorGroups.ts';
import { MAX_SAVED_VIEWS, MAX_VIEW_NAME, parseSavedViews, removeView, SAVED_VIEWS_KEY, upsertView } from '../../graph/savedViews.ts';
import type { SavedView } from '../../graph/savedViews.ts';
import { byId } from '../dom.ts';

// 저장할 보기 옵션: 눌림 버튼(점·선 종류), 체크 상자(필터 패널 스위치), 선택 칸(주변 단계), 기간(위 칩 줄의 고친 때)
// 눌림 버튼은 화면에서 모은다(선 종류가 늘어도 저장·초기화가 따라가게)
const PRESSED = ['legend-page', 'legend-db', 'legend-unreadable', ...[...document.querySelectorAll<HTMLElement>('.link-kinds .kind')].map((button) => button.id)];
// 주변만(local)은 중심 페이지를 고른 뒤에 켜야 해서 따로 맨 끝에 맞춘다
const CHECKED = ['hierarchy', 'db-nodes', 'tag-nodes', 'isolated', 'db-colors', 'tag-colors', 'recent'];
const SELECTS = ['local-depth'];
// 기간은 예전처럼 'edited-days' 이름으로 저장한다(옛 보기도 그대로 되살린다)
const PERIOD = 'edited-days';
const SKIPPED_LOCAL = '중심 페이지가 지금 그래프에 없어 주변만 보기는 켜지 않았어요.';

// 처음 쓰는 사람의 보기(F-63): graph.html에 적힌 처음 값(checked·selected)을 따른다. 점·선 종류는 모두 보이고 기간은 전체
function defaultControls(): Record<string, boolean | string> {
  const controls: Record<string, boolean | string> = { [PERIOD]: '' };
  for (const id of PRESSED) controls[id] = true;
  for (const id of [...CHECKED, 'local']) controls[id] = byId<HTMLInputElement>(id).defaultChecked;
  for (const id of SELECTS) controls[id] = [...byId<HTMLSelectElement>(id).options].find((option) => option.defaultSelected)?.value ?? '';
  return controls;
}

interface SavedViewsDeps {
  demo: boolean;
  notice: HTMLElement;
  selected: () => string | null;
  /** 주변만 보기의 중심을 고른다. 그래프에 없는 페이지면 false */
  select: (id: string) => boolean;
  /** 기간 필터('' = 전체) */
  period: { value(): string; set(value: string): void };
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * 보기 저장(C3): 위 둘째 줄의 저장한 보기 탭. 지금 보기 옵션·색 그룹·주변만 보기(중심 페이지)를 이름으로 저장하고, 이름을 누르면 되살린다.
 * 되살릴 때는 각 칸을 사용자가 누른 것처럼 바꿔(같은 처리기를 거쳐) 기억할 것은 기억하고 다시 그린다. 색 그룹은 저장소에 쓰면 색 그룹 쪽이 따라간다.
 * 태그로 쓸 속성 선택과 화면 위치(확대·이동)는 저장하지 않는다. 예시 모드는 저장하지 않는다
 *
 * 필터 패널 맨 아래 "보기 초기화"(F-59)도 여기서 한다: 보기 옵션만 처음 상태(DEFAULT_CONTROLS)로 되돌린다.
 * 사용자가 만들어 둔 색 그룹·태그로 쓸 속성·relation 역할·저장한 보기는 건드리지 않는다
 */
export function setupSavedViews({ demo, notice, selected, select, period }: SavedViewsDeps): void {
  const list = byId('saved-view-list');
  const form = byId<HTMLFormElement>('saved-view-form');
  const nameInput = byId<HTMLInputElement>('saved-view-name');
  const live = byId('live');
  let views: SavedView[] = [];
  nameInput.maxLength = MAX_VIEW_NAME;

  const write = (next: SavedView[]): Promise<void> =>
    chrome.storage.local.set({ [SAVED_VIEWS_KEY]: next }).catch((error: unknown) => {
      notice.textContent = `보기를 저장하지 못했어요: ${message(error)}`;
      throw error;
    });

  function render(): void {
    if (views.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'hint';
      empty.textContent = demo ? '예시에서는 보기를 저장하지 않아요' : '아직 저장한 보기가 없어요';
      list.replaceChildren(empty);
      return;
    }
    list.replaceChildren(
      ...views.map((view) => {
        const li = document.createElement('li');
        const apply = document.createElement('button');
        apply.type = 'button';
        apply.textContent = view.name;
        apply.addEventListener('click', () => void restore(view));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'quiet';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `${view.name} 보기 지우기`);
        remove.addEventListener('click', () => {
          views = removeView(views, view.name);
          render();
          void write(views).catch(() => undefined);
          nameInput.focus();
        });
        li.append(apply, remove);
        return li;
      }),
    );
  }

  function snapshot(): Record<string, boolean | string> {
    const controls: Record<string, boolean | string> = {};
    for (const id of PRESSED) controls[id] = byId(id).getAttribute('aria-pressed') !== 'false';
    for (const id of [...CHECKED, 'local']) controls[id] = byId<HTMLInputElement>(id).checked;
    for (const id of SELECTS) controls[id] = byId<HTMLSelectElement>(id).value;
    controls[PERIOD] = period.value();
    return controls;
  }

  const setChecked = (id: string, on: boolean | string | undefined): void => {
    const box = byId<HTMLInputElement>(id);
    if (typeof on === 'boolean' && box.checked !== on) box.click();
  };

  // 되살리는 중에 또 누르면 무시한다(색 그룹 비교·쓰기와 칸 바꾸기가 섞이지 않게)
  let restoring = false;
  async function restore(view: SavedView): Promise<void> {
    if (restoring) return;
    restoring = true;
    try {
      // 색 그룹을 먼저 쓴다: 실패하면 아무것도 바꾸지 않고 알린다(반만 되살아난 보기가 남지 않게)
      if (!demo) {
        const current = (await chrome.storage.local.get(GROUPS_KEY))[GROUPS_KEY] ?? [];
        // 같으면 쓰지 않는다(저장소에 빈 값을 새로 만들지 않게)
        if (JSON.stringify(current) !== JSON.stringify(view.groups)) await chrome.storage.local.set({ [GROUPS_KEY]: view.groups });
      }
    } catch (error) {
      notice.textContent = `"${view.name}" 보기를 되살리지 못했어요(색 그룹): ${message(error)}`;
      restoring = false;
      return;
    }
    const skipped = applyControls(view.controls, view.center);
    live.textContent = `"${view.name}" 보기를 불러왔어요.${skipped}`;
    notice.textContent = skipped.trim();
    restoring = false;
  }

  /** 보기 옵션을 칸마다 맞춘다. 주변만 보기를 켜지 못했으면 그 까닭(앞에 빈칸)을, 아니면 ''을 돌려준다 */
  function applyControls(controls: Record<string, boolean | string>, center: string | undefined): string {
    for (const id of PRESSED) {
      const button = byId(id);
      // 나중에 생긴 선 종류(예: 하위 항목·종속성)는 옛 보기에 없다: 기본값(보임)으로 둔다
      const on = controls[id] ?? true;
      if (typeof on === 'boolean' && (button.getAttribute('aria-pressed') !== 'false') !== on) button.click();
    }
    // 나중에 생긴 스위치(예: 태그별 색)는 옛 보기에 없다: 저장할 때 없던 것이므로 끈다
    for (const id of CHECKED) setChecked(id, controls[id] ?? false);
    for (const id of SELECTS) {
      const field = byId<HTMLSelectElement>(id);
      const value = controls[id];
      if (typeof value !== 'string' || field.value === value || ![...field.options].some((option) => option.value === value)) continue;
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const days = controls[PERIOD];
    if (typeof days === 'string') period.set(days);
    // 주변만 보기: 중심 페이지를 저장했으면 먼저 고르고, 그래프에 없으면 켜지 않고 알린다. 중심 없이 켜 둔 보기는 그대로 켠다
    const missing = controls.local === true && center !== undefined && !select(center);
    setChecked('local', controls.local === true && !missing);
    return missing ? ` ${SKIPPED_LOCAL}` : '';
  }

  byId('view-reset').addEventListener('click', () => {
    if (restoring) {
      notice.textContent = '저장한 보기를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.';
      return;
    }
    applyControls(defaultControls(), undefined);
    // 이 패널이 남긴 안내만 지운다(다른 오류 알림은 그대로 둔다)
    if (notice.textContent === SKIPPED_LOCAL) notice.textContent = '';
    live.textContent = '보기를 처음 상태로 되돌렸어요. 색 그룹과 저장한 보기는 그대로예요.';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (demo) {
      notice.textContent = '예시에서는 보기를 저장하지 않아요. "내 연결 지도로 돌아가기"를 누르면 저장할 수 있어요.';
      return;
    }
    if (name === '') {
      notice.textContent = '저장할 보기 이름을 적어 주세요.';
      nameInput.focus();
      return;
    }
    void (async () => {
      const controls = snapshot();
      const center = controls.local === true ? selected() : null;
      let groups: unknown[] = [];
      try {
        const stored = (await chrome.storage.local.get(GROUPS_KEY))[GROUPS_KEY];
        groups = Array.isArray(stored) ? stored : [];
      } catch (error) {
        notice.textContent = `색 그룹을 읽지 못했어요: ${message(error)}`;
        return;
      }
      const result = upsertView(views, { name, controls, groups, ...(center !== null ? { center } : {}) });
      if (result.full) {
        notice.textContent = `보기는 ${MAX_SAVED_VIEWS}개까지 저장해요. 안 쓰는 보기를 ×로 지운 뒤 저장해 주세요.`;
        return;
      }
      views = result.views;
      render();
      try {
        await write(views);
      } catch {
        return;
      }
      nameInput.value = '';
      notice.textContent = '';
      live.textContent = result.replaced ? `"${name}" 보기를 지금 보기로 바꿨어요.` : `"${name}" 보기를 저장했어요.`;
    })();
  });

  render();
  if (demo) return;
  void chrome.storage.local.get(SAVED_VIEWS_KEY).then(
    (stored) => {
      views = parseSavedViews(stored[SAVED_VIEWS_KEY]);
      render();
    },
    (error: unknown) => (notice.textContent = `저장한 보기를 읽지 못했어요: ${message(error)}`),
  );
  // 다른 Notidian 화면에서 저장·지웠거나 저장된 데이터를 지웠으면 따라간다
  chrome.storage.onChanged.addListener((changes, area) => {
    const change = changes[SAVED_VIEWS_KEY];
    if (area !== 'local' || !change) return;
    views = parseSavedViews(change.newValue);
    render();
  });
}
