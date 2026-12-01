import { pickInDirection, startNode } from '../../graph/direction.ts';
import type { Direction } from '../../graph/direction.ts';
import { neighborMap } from '../../graph/neighbors.ts';
import type { GraphData, GraphNode } from '../../graph/types.ts';
import { byId } from '../dom.ts';
import type { GraphView } from './render.ts';
import { idOf } from './viewState.ts';

interface KeyNavDeps {
  /** 지금 그린 그래프(주변만 보기면 그 일부) */
  graph: () => GraphData;
  view: () => GraphView | undefined;
  /** 고른 점과 지금 Notion 페이지(방향키를 처음 누를 때 시작점) */
  selected: () => string | null;
  current: () => string | null;
  /** 초점은 그래프에 둔 채 고른다(null이면 선택을 푼다) */
  select: (id: string | null) => void;
  /** 점을 누른 것과 같다(페이지는 Notion에서 열고, 태그·DB·읽을 수 없는 점은 패널) */
  activate: (node: GraphNode) => unknown;
}

const DIRECTIONS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/**
 * 키보드로 그래프 다니기(B2). 그래프에 초점이 있을 때 방향키는 이어진 이웃 중 그 방향에 가장 가까운 점으로 옮기고,
 * Enter는 고른 점을 누른 것처럼, Esc는 선택을 푼다(고른 점이 없으면 가운데 창 닫기 등 원래 Esc로 넘긴다).
 * 옮길 때마다 화면 읽기 프로그램에 제목과 이어진 점 수를 알린다. 화면은 배율을 그대로 두고 옮기기만 한다
 */
export function setupKeyNav(container: HTMLElement, deps: KeyNavDeps): void {
  const live = byId('live');
  const nodeOf = (id: string | null): GraphNode | undefined => (id === null ? undefined : deps.graph().nodes.find((node) => node.id === id));
  // 같은 글을 다시 넣으면 화면 읽기 프로그램이 다시 읽지 않아서, 비운 뒤 다음 프레임에 넣는다
  const say = (text: string): void => {
    live.textContent = '';
    requestAnimationFrame(() => (live.textContent = text));
  };
  // 방향키가 옮겨 갈 수 있는 점(하위 페이지 선·태그·DB 소속 선도 따라간다). 알리는 수도 이것으로 센다
  const neighborsOf = (id: string): Set<string> =>
    neighborMap(deps.graph().links.map((link) => ({ source: idOf(link.source), target: idOf(link.target) }))).get(id) ?? new Set<string>();
  const arrive = (node: GraphNode): void => {
    deps.select(node.id);
    say(`${node.title}, 이어진 점 ${neighborsOf(node.id).size}개`);
  };

  function move(direction: Direction): void {
    const graph = deps.graph();
    const from = nodeOf(deps.selected());
    if (!from) {
      const start = nodeOf(startNode(graph.nodes, [deps.selected(), deps.current()]));
      if (start) arrive(start);
      else say('그래프에 페이지가 없어요');
      return;
    }
    const view = deps.view();
    const origin = view?.positionOf(from.id);
    const neighbors = neighborsOf(from.id);
    const candidates = [...neighbors].flatMap((id) => {
      const point = view?.positionOf(id);
      return point ? [{ id, ...point }] : [];
    });
    if (!origin || candidates.length < neighbors.size) {
      // 주변만 보기로 그래프를 다시 만든 직후처럼 점이 아직 자리를 잡지 않았다
      say('점이 자리를 잡는 중이에요. 잠시 뒤 다시 눌러 주세요');
      return;
    }
    const next = nodeOf(pickInDirection(origin, candidates, direction));
    if (next) arrive(next);
    else say(neighbors.size === 0 ? `${from.title}에는 이어진 점이 없어요` : '그쪽으로 이어진 점이 없어요');
  }

  container.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = DIRECTIONS[event.key];
    if (direction) {
      event.preventDefault();
      move(direction);
    } else if (event.key === 'Enter') {
      // 꾹 누르면 같은 페이지를 여러 번 열지 않게 반복 입력은 무시한다
      if (event.repeat) return;
      const node = nodeOf(deps.selected());
      if (!node) return;
      event.preventDefault();
      deps.activate(node);
    } else if (event.key === 'Escape' && deps.selected() !== null) {
      // 가운데 창은 문서까지 올라온 Esc로 창을 닫는다. 선택이 있으면 선택만 푼다
      event.stopPropagation();
      deps.select(null);
      say('선택을 풀었어요');
    }
  });
}
