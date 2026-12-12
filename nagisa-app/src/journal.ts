import { createElement as h, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type UIEvent } from 'react';
import { ActiveActivity, ActivityHistory, ActivityOptions, ActivityPanel, StudyProgress, activityArt, activityPage, idleArt } from './activity-panel';
import { dangoModeUnavailable, dangoUnavailable, type ActivityKind, type CareResponse, type CareSnapshot } from './care';
import { useCareSnapshot } from './care-snapshot';
import { dangoEnergyCost, type DangoMode } from './dango';
import { Backpack, SnackShop, type Purchase, type Quantities } from './food-panel';
import { RelationshipPanel } from './relationship-panel';
import { defaultSettings, type JournalSection } from './settings';
import { OwnedToys, ToyShop, toyDetails } from './toy-panel';
import targetArt from './assets/dango_game/target.png';
import './journal.css';

const pages = [
  { id: 'today', label: '今日' }, { id: 'backpack', label: '背包' }, { id: 'work', label: '打工' },
  { id: 'study', label: '学习' }, { id: 'games', label: '游戏' }, { id: 'shop', label: '商店' },
  { id: 'relationship', label: '关系' }, { id: 'records', label: '记录' },
] as const;
type Page = typeof pages[number]['id'];
type BagTab = 'food' | 'toys';
type ShopTab = 'snacks' | 'toys';
type Route = { page: Page; bagTab: BagTab; shopTab: ShopTab };
type Destination = { key: string; target: string; activity?: boolean };
type LoadedCare = CareSnapshot & { ok: true };
const defaultRoute: Route = { page: 'today', bagTab: 'food', shopTab: 'snacks' };
const defaultQuantities: Quantities = { bread: '1', redBeanBread: '1', dangoSnack: '1' };
const gameModes = [
  { id: 'classic', label: '猜团子', icon: targetArt },
  { id: 'plush', label: '玩偶主题', icon: toyDetails.dangoPlush.icon, toy: 'dangoPlush' },
  { id: 'lines', label: '台词接龙', icon: toyDetails.miniStage.icon, toy: 'miniStage' },
] as const;

function routeKey(route: Route) {
  return route.page === 'backpack' ? `backpack:${route.bagTab}`
    : route.page === 'shop' ? `shop:${route.shopTab}` : route.page;
}

function Today({ care, busy, submit, goToActivity, goToFood, goToGames }: {
  care: LoadedCare; busy: boolean;
  submit(request: () => Promise<CareResponse>, message: string): Promise<void>;
  goToActivity(kind: ActivityKind): void; goToFood(): void; goToGames(): void;
}) {
  const { state, gameBusy, durations, epoch } = care;
  const current = state.activeActivity;
  const [date, setDate] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setDate(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const stats: [string, number][] = [
    ['饱食', state.fullness], ['精力', state.energy], ['心情', state.mood],
    ['好感', state.affection], ['学习点', state.studyPoints],
  ];
  const activityProps = { state, busy, submit, gameBusy, durations, epoch, goToActivity };
  return h('div', { className: 'today-page' },
    h('time', { className: 'journal-date' }, new Intl.DateTimeFormat('zh-CN', {
      weekday: 'long', month: 'long', day: 'numeric',
    }).format(date)),
    h('div', { className: 'today-hero' },
      h('img', { src: current ? activityArt[current.kind] : idleArt, alt: '古河渚', className: 'today-portrait' }),
      h('div', { className: 'today-status' }, current
        ? h(ActiveActivity, { ...activityProps, ownsActivity: current.kind === 'rest' })
        : h('div', null, h('strong', null, gameBusy ? '正在玩小游戏' : '空闲中'),
          h('p', null, gameBusy ? '游戏窗口里还有一局游戏。' : '渚现在可以开始新的活动。'),
          gameBusy && h('button', { type: 'button', onClick: goToGames }, '查看游戏')))),
    h('dl', { className: 'care-stats' }, stats.map(([label, value]) =>
      h('div', { key: label }, h('dt', null, label), h('dd', null, value)))),
    h('div', { className: 'today-actions' },
      h('button', { type: 'button', onClick: goToFood }, '去喂食'),
      h(ActivityOptions, { ...activityProps, kinds: ['rest'] })),
  );
}

function Games({ care, busy, openGame, goToToy }: {
  care: LoadedCare; busy: boolean; openGame(mode?: DangoMode): void;
  goToToy(id: 'dangoPlush' | 'miniStage'): void;
}) {
  const { state, gameBusy, gameMode } = care;
  return h('div', { className: 'games-page' },
    gameBusy && h('div', { className: 'active-activity' },
      h('strong', null, `正在玩${gameModes.find(({ id }) => id === gameMode)?.label ?? '小游戏'}`),
      h('button', { type: 'button', onClick: () => openGame() }, '继续游戏')),
    gameModes.map((mode) => {
      const locked = dangoModeUnavailable(state, mode.id);
      const reason = dangoUnavailable(state, gameBusy, mode.id);
      return h('article', { key: mode.id, className: 'game-row' },
        h('img', { src: mode.icon, alt: '' }),
        h('div', { className: 'activity-description' },
          h('h3', null, mode.label),
          h('p', null, reason ?? `每局消耗 ${dangoEnergyCost} 点精力`)),
        locked && 'toy' in mode
          ? h('button', { type: 'button', onClick: () => goToToy(mode.toy) }, '去玩具店')
          : h('button', { type: 'button', disabled: busy || Boolean(reason), onClick: () => openGame(mode.id) }, '开始游戏'));
    }));
}

export function Journal() {
  const { care, setCare, loadCare } = useCareSnapshot();
  const [route, setRoute] = useState<Route>(defaultRoute);
  const [destination, setDestination] = useState<Destination>();
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(defaultSettings.reducedMotion);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [quantities, setQuantities] = useState<Quantities>(defaultQuantities);
  const [purchase, setPurchase] = useState<Purchase>();
  const [recordGroup, setRecordGroup] = useState(0);
  const currentRoute = useRef(route);
  const currentEpoch = useRef<number | undefined>(undefined);
  const requesting = useRef<symbol | undefined>(undefined);
  const body = useRef<HTMLElement>(null);
  const scrollPositions = useRef(new Map<string, number>());
  const bookmarks = useRef<HTMLElement>(null);
  const previousEpoch = useRef<number | undefined>(undefined);
  const key = routeKey(route);
  currentEpoch.current = care?.epoch;

  function navigate(page: Page, changes: Partial<Pick<Route, 'bagTab' | 'shopTab'>> = {},
    target?: string, activity = false, keepDirectory = false) {
    const previous = currentRoute.current;
    if (body.current) scrollPositions.current.set(key, body.current.scrollTop);
    const next = { ...previous, ...changes, page };
    currentRoute.current = next;
    setRoute(next);
    setDestination(target ? { key: routeKey(next), target, activity } : undefined);
    if (!keepDirectory) setDirectoryOpen(false);
  }

  function goToActivity(kind: ActivityKind) {
    navigate(activityPage[kind], {}, `activity-option-${kind}`, true);
  }
  const externalRoute = useRef<(section: JournalSection) => void>(() => undefined);
  externalRoute.current = (section) => {
    if (section === 'feed') navigate('backpack', { bagTab: 'food' }, 'backpack-heading');
    else goToActivity(section);
  };

  useEffect(() => {
    const unsubscribe = window.pet.onJournalSection((section) => externalRoute.current(section));
    window.pet.journalReady();
    let changed = false;
    const settings = window.pet.onSettingsChanged((view) => {
      changed = true;
      setReducedMotion(view.effective.reducedMotion);
    });
    void window.pet.readSettings().then((view) => {
      if (!changed) setReducedMotion(view.effective.reducedMotion);
    }).catch(console.error);
    return () => { unsubscribe(); settings(); };
  }, []);

  useLayoutEffect(() => {
    if (!care?.ok) return;
    const old = previousEpoch.current;
    previousEpoch.current = care.epoch;
    if (old === undefined || old === care.epoch) return;
    currentRoute.current = defaultRoute;
    setRoute(defaultRoute);
    setDestination(undefined);
    setDirectoryOpen(false);
    scrollPositions.current.clear();
    if (body.current) body.current.scrollTop = 0;
    setBusy(false);
    requesting.current = undefined;
    setFeedback({});
    setQuantities(defaultQuantities);
    setPurchase(undefined);
    setRecordGroup(0);
  }, [care?.epoch, care?.ok]);

  useLayoutEffect(() => {
    if (body.current && care?.ok) body.current.scrollTop = scrollPositions.current.get(key) ?? 0;
  }, [key, care?.epoch, care?.ok]);

  useLayoutEffect(() => {
    if (!destination || destination.key !== key || !care?.ok) return;
    const target = (destination.activity && document.getElementById('active-activity'))
      || document.getElementById(destination.target) || document.getElementById('journal-page-heading');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
    setDestination(undefined);
  }, [destination, key, care?.ok]);

  function report(origin: string, message: string) {
    setFeedback((previous) => ({ ...previous, [origin]: message }));
  }

  async function submit(request: () => Promise<CareResponse>, message: string, onSuccess?: () => void) {
    if (!care?.ok || requesting.current) return;
    const origin = key;
    const epoch = care.epoch;
    const token = Symbol();
    requesting.current = token;
    setBusy(true);
    report(origin, '');
    try {
      const result = await request();
      if (epoch !== currentEpoch.current) return;
      const state = result.state;
      if (state) setCare((previous) => previous?.ok && previous.epoch === epoch && state.revision >= previous.state.revision
        ? { ...previous, state } : previous);
      report(origin, result.ok === false ? result.message : message);
      if (result.ok) onSuccess?.();
    } catch (error) {
      console.error('手账无法确认操作结果', error);
      await loadCare();
      if (epoch === currentEpoch.current) report(origin, '未收到操作结果，请查看已重新读取的养成状态。');
    } finally {
      if (requesting.current === token) {
        requesting.current = undefined;
        setBusy(false);
      }
    }
  }

  function openGame(mode?: DangoMode) {
    const epoch = care?.epoch;
    void window.pet.openDangoGame(mode).catch((error) => {
      console.error('无法打开小游戏', error);
      if (epoch === currentEpoch.current) report(key, '暂时无法打开小游戏，请重试。');
    });
  }

  const index = pages.findIndex(({ id }) => id === route.page);
  function moveBookmark(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const focused = Array.from(bookmarks.current?.querySelectorAll('button') ?? []).indexOf(event.target as HTMLButtonElement);
    const next = Math.max(0, Math.min(pages.length - 1, (focused < 0 ? index : focused) + (event.key === 'ArrowUp' ? -1 : 1)));
    navigate(pages[next].id, {}, undefined, false, true);
    bookmarks.current?.querySelectorAll('button')[next]?.focus();
  }

  function renderPage(snapshot: LoadedCare) {
    const { state, epoch, durations, gameBusy } = snapshot;
    const common = { state, epoch, busy, gameBusy, submit, openGame };
    const activityProps = { ...common, durations, goToActivity };
    switch (route.page) {
      case 'today':
        return h(Today, { care: snapshot, busy, submit, goToActivity, goToFood: () => navigate('backpack', { bagTab: 'food' }),
          goToGames: () => navigate('games') });
      case 'backpack':
        return h('div', null,
          h('div', { className: 'journal-subnav' },
            h('button', { type: 'button', 'aria-pressed': route.bagTab === 'food', onClick: () => navigate('backpack', { bagTab: 'food' }) }, '食物'),
            h('button', { type: 'button', 'aria-pressed': route.bagTab === 'toys', onClick: () => navigate('backpack', { bagTab: 'toys' }) }, '玩具'),
            h('button', { type: 'button', className: 'journal-link', onClick: () => navigate('shop', { shopTab: route.bagTab === 'food' ? 'snacks' : 'toys' }) },
              route.bagTab === 'food' ? '去零食店' : '去玩具店')),
          route.bagTab === 'food' ? h(Backpack, common) : h(OwnedToys, common));
      case 'work':
        return h(ActivityPanel, { ...activityProps, kinds: ['bakery', 'work_props'] });
      case 'study':
        return h('div', null, h(StudyProgress, { state }), h(ActivityPanel, { ...activityProps, kinds: ['study', 'rehearse'] }));
      case 'games':
        return h(Games, { care: snapshot, busy, openGame, goToToy: (id) => navigate('shop', { shopTab: 'toys' }, `toy-${id}`) });
      case 'shop':
        return h('div', null,
          h('div', { className: 'journal-subnav' },
            h('button', { type: 'button', 'aria-pressed': route.shopTab === 'snacks', onClick: () => navigate('shop', { shopTab: 'snacks' }) }, '零食店'),
            h('button', { type: 'button', 'aria-pressed': route.shopTab === 'toys', onClick: () => navigate('shop', { shopTab: 'toys' }) }, '玩具店'),
            h('button', { type: 'button', className: 'journal-link', onClick: () => navigate('backpack', { bagTab: route.shopTab === 'snacks' ? 'food' : 'toys' }) }, '查看背包')),
          route.shopTab === 'snacks' ? h(SnackShop, { ...common, quantities, purchase,
            setQuantity: (id, value) => setQuantities((previous) => ({ ...previous, [id]: value })),
            setPurchase: (receipt) => {
              setPurchase(receipt);
              if (receipt && routeKey(currentRoute.current) === 'shop:snacks') setDestination({ key, target: 'shop-receipt' });
            } }) : h(ToyShop, common));
      case 'relationship':
        return h(RelationshipPanel, common);
      case 'records':
        return h(ActivityHistory, { entries: state.activityLog, group: recordGroup, onGroup: setRecordGroup, goToActivity });
    }
  }

  return h('main', { className: 'journal', 'data-reduced-motion': reducedMotion ? '' : undefined },
    h('header', { className: 'journal-heading' },
      h('h1', null, '渚的手账'),
      h('span', { className: 'journal-balance', 'aria-label': '团子币余额' }, `团子币 ${care?.ok ? care.state.coins : '—'}`),
      h('button', { type: 'button', className: 'journal-setting', onClick: () => {
        const epoch = currentEpoch.current;
        void window.pet.openSettings().catch(() => {
          if (epoch === currentEpoch.current) report(key, '暂时无法打开设置。');
        });
      } }, '设置')),
    h('div', { className: 'journal-spread' },
      h('button', { type: 'button', className: 'journal-directory-toggle', 'aria-expanded': directoryOpen,
        'aria-controls': 'journal-bookmarks', onClick: () => setDirectoryOpen((value) => !value) }, '目录'),
      h('nav', { id: 'journal-bookmarks', ref: bookmarks, className: `journal-bookmarks${directoryOpen ? ' is-open' : ''}`,
        'aria-label': '手账书签', onKeyDown: moveBookmark },
        pages.map(({ id, label }) => h('button', { key: id, type: 'button', 'aria-current': route.page === id ? 'page' : undefined,
          onClick: () => navigate(id) }, label))),
      h('section', { className: 'journal-content', ref: body, 'aria-labelledby': route.page === 'backpack' ? 'backpack-heading' : 'journal-page-heading',
        onScroll: (event: UIEvent<HTMLElement>) => scrollPositions.current.set(key, event.currentTarget.scrollTop) },
        h('div', { key: `${care?.epoch ?? 'loading'}:${key}`, className: 'journal-page' },
          h('h2', { id: route.page === 'backpack' ? 'backpack-heading' : 'journal-page-heading', className: 'journal-page-title', tabIndex: -1 }, pages[index].label),
          feedback[key] && h('p', { className: 'care-feedback', role: 'status' }, feedback[key]),
          care?.warning && h('p', { className: 'care-notice', role: 'status' }, care.warning),
          care?.ok && care.notice && h('p', { className: 'care-notice', role: 'status' }, care.notice),
          !care?.ok ? h('div', { className: 'journal-empty' },
            h('p', { role: 'status' }, care?.ok === false ? care.message : '正在读取养成存档…'),
            care && h('button', { type: 'button', onClick: () => { setCare(undefined); void loadCare(); } }, '重试'))
            : renderPage(care)))),
    h('footer', { className: 'journal-footer' },
      h('button', { type: 'button', disabled: index === 0, onClick: () => navigate(pages[index - 1].id) }, '‹ 上一页'),
      h('span', { 'aria-live': 'polite', className: 'journal-page-number' }, `${index + 1} / ${pages.length}`),
      h('button', { type: 'button', disabled: index === pages.length - 1, onClick: () => navigate(pages[index + 1].id) }, '下一页 ›')),
  );
}
