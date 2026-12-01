import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { paletteEntries } from '../../graph/commandPalette.ts';
import type { PaletteEntry } from '../../graph/commandPalette.ts';
import { buildCommands } from './commands.ts';
import type { Command } from './commands.ts';
import type { SearchItem } from './search.ts';

type Entry = PaletteEntry<SearchItem, Command>;

// 명령 창 열고 닫기(Palette가 채운다). 열림 여부는 dialog 자신이 안다(따로 상태를 두면 늦게 오는 'close' 이벤트와 어긋난다)
let toggle = (): void => undefined;
/** ⌘K·단축키 단추: 닫혀 있으면 열고, 열려 있으면 닫는다 */
export const togglePalette = (): void => toggle();

const KIND_LABEL: Record<string, string> = { tag: '태그', database: 'DB', dbItem: 'DB 항목' };
const entryKind = (entry: Entry): string => (entry.kind === 'page' ? (KIND_LABEL[entry.page.kind ?? ''] ?? '페이지') : entry.command.group);
const entryLabel = (entry: Entry): string => (entry.kind === 'page' ? entry.page.title : entry.command.label);
const entryKey = (entry: Entry): string => (entry.kind === 'page' ? `page-${entry.page.id}` : entry.command.id);

/** 모달 dialog 열고 닫기. 닫을 때 열기 전 자리로 초점을 직접 돌려준다(브라우저가 돌려주지 않는 때가 있다) */
function useModal(onOpen: () => void, onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const returnTo = useRef<Element | null>(null);
  const open = (): void => {
    const box = dialog.current;
    if (!box || box.open) return;
    returnTo.current = document.activeElement;
    onOpen();
    box.showModal();
    input.current?.focus();
  };
  // 바로 닫는다: 그래야 고른 명령이 창 밖 단추로 초점을 옮길 수 있다(열린 모달 밖은 초점을 받지 못한다)
  const close = (): void => {
    const box = dialog.current;
    if (!box?.open) return;
    box.close();
    onClose();
    const back = returnTo.current;
    if (back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus();
    // 돌아갈 곳이 없으면 닫힌 창 안에 초점이 남지 않게 뺀다
    else if (document.activeElement instanceof HTMLElement && box.contains(document.activeElement)) document.activeElement.blur();
  };
  return { dialog, input, open, close };
}

/** 고른 줄. 키보드로 옮길 때만 그 줄이 보이게 목록을 굴린다(마우스를 올린 줄로 굴리면 목록이 저절로 흘러간다) */
function useActive(count: number) {
  const [active, setActive] = useState(0);
  const byKey = useRef(false);
  useEffect(() => {
    if (byKey.current) document.getElementById(`palette-option-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, count]);
  return {
    active: Math.min(active, Math.max(0, count - 1)),
    reset: (): void => {
      byKey.current = true;
      setActive(0);
    },
    step: (by: number): void => {
      byKey.current = true;
      setActive((now) => (count === 0 ? 0 : (now + by + count) % count));
    },
    hover: (index: number): void => {
      byKey.current = false;
      setActive(index);
    },
  };
}

function PaletteList({ entries, active, onChoose, onHover }: { entries: Entry[]; active: number; onChoose: (entry: Entry) => void; onHover: (index: number) => void }) {
  return (
    <ul id="palette-list" role="listbox" aria-label="찾은 페이지와 명령">
      {entries.map((entry, index) => (
        <li
          key={entryKey(entry)}
          id={`palette-option-${index}`}
          role="option"
          aria-selected={index === active}
          onMouseDown={(event) => {
            event.preventDefault();
            onChoose(entry);
          }}
          onMouseMove={() => onHover(index)}
        >
          <span class="palette-label">{entryLabel(entry)}</span>
          <span class="palette-kind">{entryKind(entry)}</span>
        </li>
      ))}
    </ul>
  );
}

interface SearchProps {
  input: { current: HTMLInputElement | null };
  query: string;
  count: number;
  active: number;
  onQuery: (query: string) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

function PaletteSearch({ input, query, count, active, onQuery, onKeyDown }: SearchProps) {
  return (
    <div class="palette-search">
      <svg class="icon" aria-hidden="true">
        <use href="#i-search" />
      </svg>
      <input
        ref={input}
        id="palette-input"
        type="text"
        role="combobox"
        aria-expanded={count > 0}
        aria-controls="palette-list"
        aria-autocomplete="list"
        aria-activedescendant={count > 0 ? `palette-option-${active}` : undefined}
        aria-label="페이지나 명령 찾기"
        placeholder="페이지나 명령 찾기"
        autocomplete="off"
        value={query}
        onInput={(event) => onQuery(event.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

interface ActionDeps {
  entries: Entry[];
  pointer: { active: number; step(by: number): void };
  pages: () => readonly SearchItem[];
  pick: (id: string) => void;
  close: () => void;
  /** 목록을 지금 페이지로 다시 그리기 */
  refresh: () => void;
}

/** 고르기(Enter·누르기)와 키보드: 위아래 화살표로 옮기고, Enter로 실행하고, Esc로 닫는다 */
function usePaletteActions({ entries, pointer, pages, pick, close, refresh }: ActionDeps) {
  function choose(entry: Entry | undefined): void {
    if (!entry) return;
    // 그사이 그래프에서 빠진 페이지면 고르지 않고 목록만 새로 그린다
    if (entry.kind === 'page' && !pages().some((page) => page.id === entry.page.id)) return refresh();
    // 먼저 닫아 초점을 열기 전 자리로 돌린 뒤 실행한다(고른 페이지의 서랍이 돌아갈 자리를 알 수 있게)
    close();
    if (entry.kind === 'page') pick(entry.page.id);
    else entry.command.run();
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      pointer.step(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(entries[pointer.active]);
    } else if (event.key === 'Escape') {
      // 가운데 창을 닫는 문서 Esc까지 가지 않게 여기서 닫는다
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }
  return { choose, onKeyDown };
}

/** ⌘K 명령 창(F-62): 페이지와 명령을 함께 찾는다. 위아래 화살표·Enter·Esc로 다루고, 닫으면 초점이 열기 전 자리로 돌아간다(브라우저 dialog) */
export function Palette({ pages, pick }: { pages: () => readonly SearchItem[]; pick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [commands, setCommands] = useState<Command[]>([]);
  const [, refresh] = useState(0);
  // 페이지 목록은 그래프를 다시 만들 때 바뀐다. 그릴 때마다 지금 목록으로 찾는다(검색은 가볍다)
  const entries = paletteEntries(pages(), commands, query);
  const pointer = useActive(entries.length);
  // 열 때마다 지금 화면 상태(켜짐·꺼짐, 저장한 보기)로 명령을 다시 만든다
  const modal = useModal(
    () => {
      setCommands(buildCommands());
      setQuery('');
      pointer.reset();
    },
    () => setQuery(''),
  );
  useLayoutEffect(() => {
    toggle = () => (modal.dialog.current?.open ? modal.close() : modal.open());
  });

  const { choose, onKeyDown } = usePaletteActions({ entries, pointer, pages, pick, close: modal.close, refresh: () => refresh((n) => n + 1) });

  return (
    <dialog
      ref={modal.dialog}
      id="palette"
      class="palette floating"
      aria-label="명령 창"
      // 브라우저의 Esc 닫기도 같은 길(초점 돌려주기)로
      onCancel={(event) => {
        event.preventDefault();
        modal.close();
      }}
      // 바깥(배경)을 누르면 닫는다
      onMouseDown={(event) => {
        if (event.target === modal.dialog.current) modal.close();
      }}
    >
      <PaletteSearch
        input={modal.input}
        query={query}
        count={entries.length}
        active={pointer.active}
        onQuery={(next) => {
          setQuery(next);
          pointer.reset();
        }}
        onKeyDown={onKeyDown}
      />
      <PaletteList entries={entries} active={pointer.active} onChoose={choose} onHover={pointer.hover} />
      {entries.length === 0 && <p class="hint palette-empty">맞는 페이지나 명령이 없어요</p>}
      <p class="hint palette-help">
        <kbd>↑</kbd>
        <kbd>↓</kbd> 고르기 · <kbd>Enter</kbd> 실행 · <kbd>Esc</kbd> 닫기
      </p>
    </dialog>
  );
}
