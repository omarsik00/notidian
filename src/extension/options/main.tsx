import '../ui.css';
import './options.css';
import { render } from 'preact';
import { byId } from '../dom.ts';
import { App } from './App.tsx';
import { startOptions } from './state.ts';

// 설정 화면(F-57): 상태 판 + 왼쪽 목차 + 구역별 설정 줄. 상태는 state.ts의 저장소 하나에 모은다
render(<App />, byId('app'));
void startOptions(byId('progress-live'));
