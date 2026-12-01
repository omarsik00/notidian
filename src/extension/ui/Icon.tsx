import { ICON_PATHS } from './icons.ts';
import type { IconName } from './icons.ts';

/** 선 아이콘(장식용, 화면 읽기 프로그램은 건너뛴다). 크기·색은 .icon CSS(글자색을 따른다) */
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }} />;
}
