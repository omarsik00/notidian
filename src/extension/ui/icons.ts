/** 아이콘 모양(24×24, 선으로 그림). 그래프 화면의 svg 묶음과 같은 그림을 Preact 부품에서도 쓴다 */
export const ICON_PATHS = {
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  graph: '<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="6" r="2.2"/><circle cx="12" cy="17" r="2.2"/><path d="M8 7.6 16 6.4M7.2 8.9l3.6 6.2M16.8 7.9l-3.6 7.2"/>',
  key: '<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8M16 7l2.5 2.5M14 9l2 2"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6z"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  browser: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17"/>',
  cloudOff: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 9.1 4.5 4.5 0 0 0 7 18z"/><path d="M4 4l16 16"/>',
} as const;

export type IconName = keyof typeof ICON_PATHS;
