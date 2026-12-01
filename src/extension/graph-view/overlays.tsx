import { render } from 'preact';
import { byId } from '../dom.ts';
import type { Message, ViewMode } from '../messages.ts';
import type { Insets } from './fitMath.ts';
import { createNodeToolbar, NodeToolbar } from './nodeToolbar.tsx';
import { Palette, togglePalette } from './palette.tsx';
import type { GraphView } from './render.ts';
import type { SearchItem } from './search.ts';

interface OverlayDeps {
  mode: ViewMode;
  /** 찾을 수 있는 페이지(제목 검색과 같은 목록) */
  pages: () => readonly SearchItem[];
  /** 페이지 고르기(검색으로 고른 것처럼 서랍을 열고 초점을 옮긴다) */
  pick: (id: string) => void;
  selected: () => string | null;
  view: () => GraphView | undefined;
  insets: () => Insets;
}

// 맥은 ⌘, 그 밖은 Ctrl
const KEY_HINT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K';

/**
 * 그래프 위에 Preact로 그리는 것(5단계): ⌘K 명령 창(palette.tsx)과 점 옆 도구줄(nodeToolbar.tsx).
 * 문서 단축키도 여기서 받는다: ⌘K/Ctrl+K로 명령 창을 열고 닫고, 가운데 창에서는 Esc로 창 전체를 닫는다.
 */
export function setupOverlays({ mode, pages, pick, selected, view, insets }: OverlayDeps): { frame(): void } {
  render(<Palette pages={pages} pick={pick} />, byId('palette-root'));
  render(<NodeToolbar />, byId('node-toolbar-root'));
  for (const hint of document.querySelectorAll('.palette-key')) hint.textContent = KEY_HINT;
  byId('palette-open').addEventListener('click', togglePalette);

  document.addEventListener('keydown', (event) => {
    // 한글 자판에서는 key가 'ㅏ'일 수 있어 자판 위치(code)도 본다
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && (event.key.toLowerCase() === 'k' || event.code === 'KeyK')) {
      event.preventDefault();
      togglePalette();
      return;
    }
    // ⚙ 메뉴·명령 창이 열려 있으면 Esc는 그것만 닫는다(브라우저가 이 처리 뒤에 닫으므로 아직 열린 상태로 보인다)
    if (event.key === 'Escape' && mode === 'center' && !document.querySelector(':popover-open, dialog[open]')) {
      void chrome.runtime.sendMessage({ type: 'close-overlay' } satisfies Message);
    }
  });

  const frame = createNodeToolbar({ selected, pointOf: (id) => view()?.screenOf(id), insets });
  // 그래프가 멈춰 있어도(다시 그리지 않음) 둘레가 바뀌면 도구줄을 다시 맞춘다: 필터 패널을 열고 접을 때, 주변만 스위치처럼 상태만 바뀔 때.
  // 서랍 열고 닫기·창 크기 바꾸기는 그래프를 다시 그려서 frame이 불린다.
  // (ResizeObserver로 둘레를 지켜보면 뒤에 깔린 탭의 옆 패널이 눈에 띄게 느려져서 쓰지 않는다. 자동 점검 sidePanelFollow에서 확인)
  byId('filter-toggle').addEventListener('click', frame);
  document.addEventListener('change', frame);
  return { frame };
}
