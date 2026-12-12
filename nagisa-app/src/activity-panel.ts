import { createElement as h, useEffect, useState } from 'react';
import { activityRules, activityUnavailable, dramaClubStudyPoints, remainingSeconds,
  specialLineStudyPoints, specialStudyLine, type Activity, type ActivityDurations, type ActivityKind,
  type Care, type CareResponse, type Reward } from './care';
import rest from './assets/rest/000.png';
import bakery from './assets/work_bakery/000.png';
import study from './assets/study/000.png';
import rehearse from './assets/rehearse/000.png';
import workProps from './assets/work_props/000.png';
import idle from './assets/idle_blink/000.png';

export const activityArt: Record<ActivityKind, string> = { rest, bakery, study, rehearse, work_props: workProps };
export const idleArt = idle;
export const activityPage = {
  rest: 'today', bakery: 'work', work_props: 'work', study: 'study', rehearse: 'study',
} as const satisfies Record<ActivityKind, string>;

type Submit = (request: () => Promise<CareResponse>, message: string) => Promise<void>;

function rewards(reward: Reward, estimated = false): string {
  const values: [string, number][] = [
    ['团子币', reward.coins], ['精力', reward.energy], ['心情', reward.mood],
    [estimated ? '好感最多' : '好感', reward.affection], ['学习点', reward.studyPoints],
  ];
  return values.filter(([, value]) => value !== 0).map(([label, value]) =>
    `${label} ${value > 0 ? '+' : '−'}${Math.abs(value)}`).join('，');
}

function durationLabel(ms: number): string {
  return ms % 60_000 === 0 ? `${ms / 60_000} 分钟` : `${Math.ceil(ms / 1000)} 秒`;
}

function countdown(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function cancellationMessage({ kind, reward }: Activity): string {
  const { label, cost } = activityRules[kind];
  const spent = cost > 0 ? `已消耗 ${cost} 精力，` : '';
  const forfeited = reward.studyPoints > 0 ? '本次不获得学习点。'
    : reward.coins > 0 ? '本次没有工资。'
    : reward.energy > 0 ? '本次不会恢复精力。' : '本次没有收益。';
  return `现在结束${label}吗？${spent}${forfeited}`;
}

type ActivityProps = {
  state: Care; durations: ActivityDurations; gameBusy: boolean; busy: boolean; submit: Submit; epoch: number;
  goToActivity(kind: ActivityKind): void;
};

export function ActiveActivity({ state, busy, submit, epoch, ownsActivity, goToActivity }: ActivityProps & { ownsActivity: boolean }) {
  const [confirmation, setConfirmation] = useState<{ activity: Activity; revision: number }>();
  const [, tick] = useState(0);
  const activity = state.activeActivity;

  useEffect(() => {
    setConfirmation(undefined);
    if (!activity) return;
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activity?.id]);

  if (!activity) return null;
  const remaining = remainingSeconds(activity, Date.now());
  const confirm = confirmation?.activity.id === activity.id ? confirmation : undefined;
  return h('div', { className: 'active-activity', id: 'active-activity', tabIndex: -1 },
    h('strong', null, `正在${activityRules[activity.kind].label}`),
    h('p', { className: 'activity-countdown' }, remaining ? `剩余 ${countdown(remaining)}` : '正在结算'),
    h('p', { className: 'activity-estimate' }, `预计：${activity.kind === 'rest'
      ? `精力 +${Math.min(100 - state.energy, activity.reward.energy)}` : rewards(activity.reward, true)}`),
    !ownsActivity ? h('button', { type: 'button', onClick: () => goToActivity(activity.kind) }, '查看进度')
      : !confirm && h('button', { type: 'button', disabled: busy || remaining === 0,
        onClick: () => setConfirmation({ activity, revision: state.revision }) }, '取消活动'),
    ownsActivity && confirm && h('div', { className: 'activity-confirm', role: 'group', 'aria-label': '确认取消活动' },
      h('p', null, cancellationMessage(confirm.activity)),
      h('button', { type: 'button', disabled: busy, onClick: () => setConfirmation(undefined) }, '继续活动'),
      h('button', { type: 'button', disabled: busy, onClick: async () => {
        await submit(() => window.pet.cancelActivity(confirm.activity.id, confirm.revision, epoch), '已取消活动。');
        setConfirmation(undefined);
      } }, '确认取消')),
  );
}

const activityActions: Record<ActivityKind, string> = {
  rest: '安排休息', bakery: '开始帮工', work_props: '开始整理', study: '开始温习', rehearse: '开始排练',
};

export function ActivityOptions({ state, durations, gameBusy, busy, submit, epoch, kinds, goToActivity }: ActivityProps & {
  kinds: readonly ActivityKind[];
}) {
  return h('section', { className: 'care-activities', 'aria-label': '活动选项' },
    kinds.filter((kind) => state.activeActivity?.kind !== kind).map((kind) => {
      const unavailable = activityUnavailable(state, kind, gameBusy);
      const { label, cost, reward, minStudy } = activityRules[kind];
      const locked = state.studyPoints < minStudy;
      const description = kind === 'rest' ? `预计恢复 ${Math.min(reward.energy, 100 - state.energy)} 点精力`
        : `消耗 ${cost} 精力，完成后${rewards(reward, true)}`;
      return h('article', { className: 'activity-row', key: kind, id: `activity-option-${kind}`, tabIndex: -1 },
        kind !== 'rest' && h('img', { className: 'activity-art', src: activityArt[kind], alt: '' }),
        h('div', { className: 'activity-description' },
          h('h3', null, label),
          h('p', null, `${durationLabel(durations[kind])} · ${description}`),
          unavailable && h('p', { className: 'activity-reason' }, unavailable),
          locked && unavailable !== `还差 ${minStudy - state.studyPoints} 学习点。` &&
            h('p', { className: 'activity-reason' }, `还差 ${minStudy - state.studyPoints} 学习点。`)),
        locked && activityPage[kind] === 'work' ?
          h('button', { type: 'button', onClick: () => goToActivity('study') }, '去学习')
          : h('button', { type: 'button', disabled: busy || Boolean(unavailable),
            onClick: () => { void submit(() => window.pet.startActivity(kind, state.revision, epoch), `已开始${label}。`); },
          }, kind === 'rest' ? `休息 ${durationLabel(durations[kind])}` : activityActions[kind]),
      );
    }),
  );
}

export function ActivityPanel(props: ActivityProps & { kinds: readonly ActivityKind[] }) {
  const activeKind = props.state.activeActivity?.kind;
  return h('div', { className: 'journal-activities' },
    h(ActiveActivity, { ...props, ownsActivity: activeKind !== undefined && props.kinds.includes(activeKind) }),
    h(ActivityOptions, props));
}

export function StudyProgress({ state }: { state: Care }) {
  const message = state.studyPoints >= specialLineStudyPoints ? `专属待机语句 “${specialStudyLine}”`
    : state.studyPoints >= dramaClubStudyPoints ? `再得 ${specialLineStudyPoints - state.studyPoints} 学习点，解锁专属待机语句。`
    : `再得 ${dramaClubStudyPoints - state.studyPoints} 学习点，开放戏剧部活动。`;
  return h('section', { className: 'study-summary', 'aria-label': '学习进度' },
    h('strong', null, `${state.studyPoints} 学习点`), h('p', null, message));
}

export function ActivityHistory({ entries, group, onGroup, goToActivity }: {
  entries: Care['activityLog']; group: number; onGroup(group: number): void; goToActivity(kind: ActivityKind): void;
}) {
  const groups = Math.max(1, Math.ceil(entries.length / 5));
  const current = Math.min(group, groups - 1);
  if (!entries.length) return h('div', { className: 'journal-empty' },
    h('p', null, '现在还没有活动记录。'),
    h('div', { className: 'journal-actions' },
      h('button', { type: 'button', onClick: () => goToActivity('bakery') }, '去打工'),
      h('button', { type: 'button', onClick: () => goToActivity('study') }, '去学习')));
  return h('section', { className: 'activity-history', 'aria-label': '最近活动' },
    h('ul', null, entries.slice(current * 5, current * 5 + 5).map((entry) => h('li', { key: entry.id },
      h('div', { className: 'history-line' },
        h('strong', null, activityRules[entry.kind].label),
        h('span', { className: entry.outcome === 'completed' ? 'history-done' : 'history-canceled' },
          entry.outcome === 'completed' ? '完成' : '取消')),
      h('time', { dateTime: new Date(entry.endedAt).toISOString() }, new Date(entry.endedAt).toLocaleString('zh-CN', { hour12: false })),
      h('span', null, entry.outcome === 'completed' ? rewards(entry.actual) || '数值已达上限' : '无收益')))),
    h('div', { className: 'record-pagination' },
      h('button', { type: 'button', disabled: current === 0, onClick: () => onGroup(current - 1) }, '更近'),
      h('span', null, `${current + 1} / ${groups} 组`),
      h('button', { type: 'button', disabled: current === groups - 1, onClick: () => onGroup(current + 1) }, '更早')),
  );
}
