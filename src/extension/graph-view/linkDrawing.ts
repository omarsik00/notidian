import { linkStyleOf } from '../../graph/linkStyle.ts';
import type { LinkStyle } from '../../graph/linkStyle.ts';
import type { GraphLink } from '../../graph/types.ts';
import { ARROW_LENGTH, LABEL_FONT, LINK, THIN_LINK } from './drawing.ts';
import { idOf, isActive, radiusOf } from './viewState.ts';
import { isStructural } from '../../graph/structural.ts';
import type { ViewNode, ViewState } from './viewState.ts';

// 선을 종류별 모양으로 늘 그린다(F-41). 실선은 force-graph가 그대로 그리고, 화살표도 force-graph가 그린다.
// 평소 선은 평소 색·두께로 한꺼번에(drawIdleStyledLinks), 강조된 선은 진한 색·굵게 하나씩(drawStyledLink) 그린다

const ACTIVE_WIDTH = 2.2;
const DOUBLE_WIDTH = 1.1;
// 평소 이중선은 두 줄이라 한 줄 선(LINK)보다 조금 가늘게
const IDLE_DOUBLE_WIDTH = 0.8;
// 이중선 두 줄 사이 거리의 절반(화면 px)
const DOUBLE_GAP = 1.6;
// 계층 선(긴 점선 [4, 3])과 헷갈리지 않게 동그란 점선으로 그린다(둥근 끝 + 아주 짧은 선)
const SYNCED_DASH = [0.1, 4];
// @ 글자 크기(화면 px). 확대·축소해도 같은 크기로 보이게 배율로 나눈다
const AT_SIZE = 9;
// 하위 항목(F-55): 하위 페이지 선([4, 3], 회색 가는 선)보다 긴 점선. 하위 항목은 실제 연결이라 연결 선 색·굵기로 그린다
const SUB_ITEM_DASH = [7, 3];
// 종속성(F-55): 선 가운데 화살촉(막는 일 → 막힌 일). 화살표가 없는 평소에도 방향이 보이게
const CHEVRON = 6.5;
const IDLE_CHEVRON = 5;
// 평소 선의 @ 글자는 작게(강조된 선이 눈에 띄게)
const IDLE_AT_SIZE = 7;
// @가 이만큼도 안 들어가는 짧은 선은 실선으로 그린다(글자 하나로는 선처럼 안 보인다)
const MIN_ATS = 2;

/** 이 선을 직접 그릴지: 하위 페이지 선·소속 선이 아니고, 실선이 아닌 종류(강조 여부와 상관없이) */
export function styledStyle(link: GraphLink): Exclude<LinkStyle, 'plain'> | null {
  if (isStructural(link)) return null;
  const style = linkStyleOf(link.kinds);
  return style === 'plain' ? null : style;
}

interface Ends {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  ux: number;
  uy: number;
  length: number;
}

// 두 점 가장자리 사이의 선분. 화살표가 있는 쪽은 `trim`만큼 더 줄인다(글자가 화살표에 덮이지 않게)
function endsOf(source: ViewNode, target: ViewNode, trim: { start: number; end: number }): Ends | null {
  if (source.x === undefined || source.y === undefined || target.x === undefined || target.y === undefined) return null;
  const length = Math.hypot(target.x - source.x, target.y - source.y);
  if (length === 0) return null;
  const [ux, uy] = [(target.x - source.x) / length, (target.y - source.y) / length];
  const start = radiusOf(source) + 1 + trim.start;
  const end = radiusOf(target) + 1 + trim.end;
  if (start + end >= length) return null;
  return { x1: source.x + ux * start, y1: source.y + uy * start, x2: target.x - ux * end, y2: target.y - uy * end, ux, uy, length: length - start - end };
}

type Way = 'forward' | 'back' | 'both';

/** 종속성이 어느 쪽으로 막는지(source → target이 forward). 같은 쌍의 다른 종류(@언급 등)의 방향은 보지 않는다 */
export function dependencyWay(link: GraphLink): Way {
  if (!link.directions) return 'forward';
  const forward = link.directions.forward.includes('dependency');
  const back = link.directions.back.includes('dependency');
  return forward && back ? 'both' : back ? 'back' : 'forward';
}

// 선 가운데에 방향 화살촉(채운 삼각형)을 더한다. `both`면 두 방향 모두(서로 막는 두 일)
function addChevrons(ctx: CanvasRenderingContext2D, ends: Ends, size: number, way: Way): void {
  const [mx, my] = [(ends.x1 + ends.x2) / 2, (ends.y1 + ends.y2) / 2];
  const both = way === 'both';
  for (const sign of way === 'both' ? [1, -1] : way === 'back' ? [-1] : [1]) {
    const [ux, uy] = [ends.ux * sign, ends.uy * sign];
    // 두 개면 겹치지 않게 서로 반대쪽으로 조금 비킨다
    const shift = both ? size : 0;
    const [tx, ty] = [mx + ux * (size + shift), my + uy * (size + shift)];
    const [bx, by] = [mx + ux * shift - ux * size * 0.2, my + uy * shift - uy * size * 0.2];
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx - uy * size * 0.8, by + ux * size * 0.8);
    ctx.lineTo(bx + uy * size * 0.8, by - ux * size * 0.8);
    ctx.closePath();
  }
}

function strokeLine(ctx: CanvasRenderingContext2D, ends: Ends, offset = 0): void {
  ctx.beginPath();
  addLine(ctx, ends, offset);
  ctx.stroke();
}

// 선을 따라 @를 늘어놓는다. 왼쪽으로 가는 선은 글자가 뒤집히지 않게 반대쪽 끝에서 쓴다
function drawAts(ctx: CanvasRenderingContext2D, ends: Ends, scale: number): boolean {
  ctx.font = `700 ${AT_SIZE / scale}px ${LABEL_FONT}`;
  const width = ctx.measureText('@').width;
  const count = Math.floor(ends.length / width);
  if (count < MIN_ATS) return false;
  const text = '@'.repeat(count);
  const leftward = ends.ux < 0;
  ctx.save();
  ctx.translate(leftward ? ends.x2 : ends.x1, leftward ? ends.y2 : ends.y1);
  ctx.rotate(Math.atan2(ends.uy, ends.ux) + (leftward ? Math.PI : 0));
  ctx.textBaseline = 'middle';
  // 남는 길이를 반씩 나눠 가운데에 놓는다
  ctx.fillText(text, (ends.length - ctx.measureText(text).width) / 2, 0);
  ctx.restore();
  return true;
}

/**
 * 강조된 선을 종류별 모양으로 그린다(force-graph의 'after' 그리기, 기본 선을 다 그린 뒤라 다른 선에 덮이지 않는다).
 * 이 선의 기본 선은 투명하게 그려지고, 화살표는 force-graph(끝)와 drawBackArrow(시작)가 그린다
 */
export function drawStyledLink(state: ViewState, link: GraphLink, style: Exclude<LinkStyle, 'plain'>, ctx: CanvasRenderingContext2D, scale: number): void {
  const source = state.nodes.get(idOf(link.source));
  const target = state.nodes.get(idOf(link.target));
  if (!source || !target) return;
  const full = endsOf(source, target, { start: 0, end: 0 });
  if (!full) return;
  ctx.save();
  ctx.strokeStyle = state.palette.linkActive;
  ctx.fillStyle = state.palette.linkActive;
  if (style === 'relation') {
    ctx.lineWidth = DOUBLE_WIDTH / scale;
    strokeLine(ctx, full, DOUBLE_GAP / scale);
    strokeLine(ctx, full, -DOUBLE_GAP / scale);
  } else if (style === 'synced') {
    ctx.lineWidth = ACTIVE_WIDTH / scale;
    ctx.lineCap = 'round';
    ctx.setLineDash(SYNCED_DASH.map((step) => step / scale));
    strokeLine(ctx, full);
  } else if (style === 'subItem') {
    ctx.lineWidth = ACTIVE_WIDTH / scale;
    ctx.setLineDash(SUB_ITEM_DASH.map((step) => step / scale));
    strokeLine(ctx, full);
  } else if (style === 'dependency') {
    ctx.lineWidth = ACTIVE_WIDTH / scale;
    strokeLine(ctx, full);
    ctx.beginPath();
    addChevrons(ctx, full, CHEVRON / scale, dependencyWay(link));
    ctx.fill();
  } else {
    // @ 글자는 화살표에 덮이지 않게 화살표 길이만큼 띄운다. 두 점이 가까워 자리가 없으면 실선으로 그린다
    const trimmed = endsOf(source, target, { start: link.bidirectional ? ARROW_LENGTH : 0, end: ARROW_LENGTH });
    if (!trimmed || !drawAts(ctx, trimmed, scale)) {
      ctx.lineWidth = ACTIVE_WIDTH / scale;
      strokeLine(ctx, full);
    }
  }
  ctx.restore();
}

// 평소 @언급 선의 @ 줄 그림. 선마다 글자를 그리면(fillText) 선 5,000개에서 12fps라, @를 늘어놓은 그림을 한 번 만들어 필요한 길이만큼 잘라 쓴다
const STRIP_ATS = 120;
interface AtStrip {
  canvas: HTMLCanvasElement;
  color: string;
  ratio: number;
  /** @ 한 글자 너비와 그림 높이(화면 px) */
  glyph: number;
  height: number;
}
let strip: AtStrip | null = null;

function atStrip(color: string): AtStrip {
  const ratio = Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1));
  if (strip && strip.color === color && strip.ratio === ratio) return strip;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `700 ${IDLE_AT_SIZE * ratio}px ${LABEL_FONT}`;
  if (ctx) ctx.font = font;
  const glyph = (ctx?.measureText('@').width ?? IDLE_AT_SIZE * ratio) / ratio;
  const height = Math.ceil(IDLE_AT_SIZE * 1.4);
  canvas.width = Math.ceil(glyph * STRIP_ATS * ratio);
  canvas.height = height * ratio;
  if (ctx) {
    // 크기를 바꾸면 글꼴 설정이 지워져 다시 정한다
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText('@'.repeat(STRIP_ATS), 0, canvas.height / 2);
  }
  strip = { canvas, color, ratio, glyph, height };
  return strip;
}

export interface StyledLink {
  link: GraphLink;
  style: Exclude<LinkStyle, 'plain'>;
}

/** 데이터가 바뀔 때 한 번: 종류별 모양으로 그릴 선만 골라 둔다(프레임마다 종류를 다시 따지지 않게) */
export const styledLinksOf = (links: readonly GraphLink[]): Map<GraphLink, StyledLink['style']> =>
  new Map(links.flatMap((link) => {
    const style = styledStyle(link);
    return style ? [[link, style] as const] : [];
  }));

function addLine(ctx: CanvasRenderingContext2D, ends: Ends, offset = 0): void {
  const [nx, ny] = [-ends.uy * offset, ends.ux * offset];
  ctx.moveTo(ends.x1 + nx, ends.y1 + ny);
  ctx.lineTo(ends.x2 + nx, ends.y2 + ny);
}

/**
 * 강조되지 않은 선을 종류별 모양으로 한꺼번에 그린다(프레임마다 한 번). 선마다 따로 칠하면 선 5,000개에서
 * 89→20fps로 떨어져서, 이중선·동그란 점선·짧은 실선은 종류마다 한 번에 칠하고 @ 줄은 만들어 둔 그림을 잘라 쓴다
 */
export function drawIdleStyledLinks(state: ViewState, links: ReadonlyMap<GraphLink, StyledLink['style']>, ctx: CanvasRenderingContext2D, scale: number): void {
  const relation: Ends[] = [];
  const synced: Ends[] = [];
  const mention: Ends[] = [];
  const subItem: Ends[] = [];
  const dependency: { ends: Ends; way: Way }[] = [];
  // 화면 밖 선은 건너뛴다(확대했을 때 긴 @ 줄이 많으면 보이지 않는 곳까지 그리느라 느려진다). 확대·이동만 있고 회전은 없다
  const { a, d, e, f } = ctx.getTransform();
  const [left, top] = [-e / a, -f / d];
  const [right, bottom] = [left + ctx.canvas.width / a, top + ctx.canvas.height / d];
  for (const [link, style] of links) {
    if (isActive(state, link)) continue;
    const source = state.nodes.get(idOf(link.source));
    const target = state.nodes.get(idOf(link.target));
    const ends = source && target ? endsOf(source, target, { start: 0, end: 0 }) : null;
    if (!ends || Math.max(ends.x1, ends.x2) < left || Math.min(ends.x1, ends.x2) > right || Math.max(ends.y1, ends.y2) < top || Math.min(ends.y1, ends.y2) > bottom) continue;
    if (style === 'dependency') dependency.push({ ends, way: dependencyWay(link) });
    else (style === 'relation' ? relation : style === 'synced' ? synced : style === 'subItem' ? subItem : mention).push(ends);
  }
  const color = state.thinLinks ? state.palette.thinLink : state.palette.link;
  const width = (state.thinLinks ? THIN_LINK : LINK) / scale;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  if (relation.length > 0) {
    ctx.lineWidth = IDLE_DOUBLE_WIDTH / scale;
    ctx.beginPath();
    for (const ends of relation) {
      addLine(ctx, ends, DOUBLE_GAP / scale);
      addLine(ctx, ends, -DOUBLE_GAP / scale);
    }
    ctx.stroke();
  }
  // @가 두 개도 안 들어가는 짧은 @언급 선은 실선으로 모아 그린다
  const short: Ends[] = [];
  if (mention.length > 0) {
    const strip = atStrip(color);
    const base = ctx.getTransform();
    for (const ends of mention) {
      const count = Math.floor((ends.length * scale) / strip.glyph);
      if (count < MIN_ATS) {
        short.push(ends);
        continue;
      }
      // 화면 px 크기의 그림을 배율로 나눠 그려, 확대·축소해도 같은 크기로 보인다. 그림보다 긴 선은 그림을 이어 붙인다
      const [glyph, h] = [strip.glyph / scale, strip.height / scale];
      // 왼쪽으로 가는 선은 글자가 뒤집히지 않게 반대쪽 끝에서 반대 방향으로. 이동·회전을 행렬 하나로 정한다(호출 수를 줄인다)
      const leftward = ends.ux < 0;
      const [cos, sin] = leftward ? [-ends.ux, -ends.uy] : [ends.ux, ends.uy];
      const [x, y] = leftward ? [ends.x2, ends.y2] : [ends.x1, ends.y1];
      ctx.setTransform(base.a * cos + base.c * sin, base.b * cos + base.d * sin, base.c * cos - base.a * sin, base.d * cos - base.b * sin, base.a * x + base.c * y + base.e, base.b * x + base.d * y + base.f);
      const start = (ends.length - count * glyph) / 2;
      for (let done = 0; done < count; done += STRIP_ATS) {
        const part = Math.min(STRIP_ATS, count - done);
        ctx.drawImage(strip.canvas, 0, 0, part * strip.glyph * strip.ratio, strip.canvas.height, start + done * glyph, -h / 2, part * glyph, h);
      }
    }
    ctx.setTransform(base);
  }
  ctx.lineWidth = width;
  if (short.length > 0) {
    ctx.beginPath();
    for (const ends of short) addLine(ctx, ends);
    ctx.stroke();
  }
  if (dependency.length > 0) {
    ctx.beginPath();
    for (const { ends } of dependency) addLine(ctx, ends);
    ctx.stroke();
    ctx.beginPath();
    for (const { ends, way } of dependency) addChevrons(ctx, ends, IDLE_CHEVRON / scale, way);
    ctx.fill();
  }
  if (subItem.length > 0) {
    ctx.setLineDash(SUB_ITEM_DASH.map((step) => step / scale));
    ctx.beginPath();
    for (const ends of subItem) addLine(ctx, ends);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (synced.length > 0) {
    ctx.lineCap = 'round';
    ctx.setLineDash(SYNCED_DASH.map((step) => step / scale));
    ctx.beginPath();
    for (const ends of synced) addLine(ctx, ends);
    ctx.stroke();
  }
  ctx.restore();
}
