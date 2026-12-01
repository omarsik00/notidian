import type { ComponentChildren } from 'preact';

interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ComponentChildren;
  id?: string;
  disabled?: boolean;
  describedBy?: string;
}

/** 바로 반영되는 켜고 끄기(C2). role="switch" 단추라 Space·Enter로 바뀌고, 상태는 aria-checked로 읽힌다 */
export function Switch({ checked, onChange, children, id, disabled, describedBy }: SwitchProps) {
  return (
    <button type="button" class="switch" role="switch" id={id} aria-checked={checked} disabled={disabled} aria-describedby={describedBy} onClick={() => onChange(!checked)}>
      <span class="track" aria-hidden="true" />
      <span class="label">{children}</span>
    </button>
  );
}
