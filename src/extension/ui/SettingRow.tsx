import type { ComponentChildren } from 'preact';

interface SettingRowProps {
  title: ComponentChildren;
  desc?: ComponentChildren;
  /** 두 줄이 넘는 설명은 "자세히"로 접는다(S3) */
  more?: ComponentChildren;
  children?: ComponentChildren;
  id?: string;
}

/** 설정 한 줄(S3): 왼쪽 제목·한 줄 설명(·자세히), 오른쪽 조작. 좁으면 위아래로 */
export function SettingRow({ title, desc, more, children, id }: SettingRowProps) {
  return (
    <div class="setting-row" id={id}>
      <div class="text">
        <div class="title">{title}</div>
        {desc ? <div class="desc">{desc}</div> : null}
        {more ? (
          <details>
            <summary>자세히</summary>
            {more}
          </details>
        ) : null}
      </div>
      {children ? <div class="control">{children}</div> : null}
    </div>
  );
}
