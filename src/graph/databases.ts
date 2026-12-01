import type { GraphData, GraphLink, GraphNode, PageRecord } from './types.ts';

/** DB 점 ID 앞머리. 페이지 ID(UUID)·태그 점(`tag:`)과 겹치지 않는다 */
export const DB_PREFIX = 'db:';

/** 저장소 열쇠: DB(데이터 소스) ID → 상위 페이지·주소(F-53). DB 이름(`databaseNames`)과 함께 묻고 함께 지운다 */
export const DATABASE_PARENTS_KEY = 'databaseParents';

/** 저장소 열쇠: DB 점 보기(F-52). 저장된 데이터 지우기로 함께 지운다 */
export const DB_NODES_KEY = 'showDbNodes';

/** DB가 있는 곳. 권한이 없거나 상위가 페이지가 아니면 비어 있다(다시 묻지 않게 빈 값도 저장한다) */
export interface DatabasePlace {
  parentPageId?: string;
  url?: string;
}

export interface DatabaseNodeOptions {
  nameOf: (databaseId: string) => string;
  places: Readonly<Record<string, DatabasePlace>>;
  /** 하위 페이지 선을 켰으면 DB 점 → 상위 페이지 선도 그린다(위치 관계는 그 스위치가 맡는다) */
  hierarchy: boolean;
}

/**
 * 그래프에 있는 읽을 수 있는 DB 항목의 DB마다 큰 점을 더하고, DB → 항목 소속 선으로 잇는다(F-52).
 * 소속 선은 연결이 아니라 항목의 연결 수는 그대로다. 상위 페이지가 그래프에 있으면 하위 페이지 선처럼 잇는다(F-53).
 */
export function withDatabaseNodes(graph: GraphData, pages: ReadonlyMap<string, PageRecord>, { nameOf, places, hierarchy }: DatabaseNodeOptions): GraphData {
  const databases = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  for (const node of graph.nodes) {
    const databaseId = pages.get(node.id)?.databaseId;
    if (!databaseId || node.unreadable) continue;
    const id = `${DB_PREFIX}${databaseId}`;
    const database = databases.get(id) ?? { id, title: nameOf(databaseId), kind: 'database' as const, unreadable: false, degree: 0, members: 0, group: databaseId };
    database.members = (database.members ?? 0) + 1;
    databases.set(id, database);
    links.push({ source: id, target: node.id, bidirectional: false, kinds: [], hierarchy: false, member: true });
  }
  if (databases.size === 0) return graph;
  if (hierarchy) {
    const present = new Set(graph.nodes.map((node) => node.id));
    for (const database of databases.values()) {
      const parent = database.group ? places[database.group]?.parentPageId : undefined;
      if (parent && present.has(parent)) links.push({ source: parent, target: database.id, bidirectional: false, kinds: [], hierarchy: true });
    }
  }
  return { nodes: [...graph.nodes, ...databases.values()], links: [...graph.links, ...links] };
}

/** DB 점 ID에서 DB(데이터 소스) ID. DB 점이 아니면 undefined */
export function databaseIdOf(nodeId: string): string | undefined {
  return nodeId.startsWith(DB_PREFIX) ? nodeId.slice(DB_PREFIX.length) : undefined;
}
