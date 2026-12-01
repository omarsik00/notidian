import type { GraphLink, GraphNode } from './types.ts';

/** 하위 페이지 선 스위치를 기억하는 열쇠(chrome.storage.local). DB 점·태그 점 스위치와 같이 기억한다(2026-12-01) */
export const HIERARCHY_KEY = 'showHierarchy';

/** 연결이 아니라 위치·묶음을 보여 주는 선(하위 페이지 선, 태그 소속 선). 연결 수·받은·보낸 연결·경로에 넣지 않는다. */
export const isStructural = (link: Pick<GraphLink, 'hierarchy' | 'member'>): boolean => link.hierarchy || link.member === true;

/** 페이지를 묶어 보여 주는 점(태그·DB). 목록·CSV·경로·언급에는 넣지 않고, 누르면 묶인 페이지를 보여 준다 */
export const isGroupNode = (node: Pick<GraphNode, 'kind'>): boolean => node.kind === 'tag' || node.kind === 'database';
