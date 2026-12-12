import { createElement as h, type ChangeEvent } from 'react';
import { canClaimBread, foodIds, foods, foodUnavailable, previewFood, purchaseUnavailable,
  type Care, type CareResponse, type FoodId } from './care';
import { foodArt } from './food-art';

type Submit = (request: () => Promise<CareResponse>, message: string, onSuccess?: () => void) => Promise<void>;
type Props = { state: Care; gameBusy: boolean; busy: boolean; submit: Submit; epoch: number };

function effects(id: FoodId): string {
  const { fullness, mood, affection } = foods[id];
  return [`饱食 +${fullness}`, mood ? `心情 +${mood}` : '', `好感 +${affection}`].filter(Boolean).join(' · ');
}

function feedPreview(state: Care, id: FoodId): string {
  const next = previewFood(state, id);
  return [`饱食 ${state.fullness} → ${next.fullness}`,
    foods[id].mood ? `心情 ${state.mood} → ${next.mood}` : '',
    `好感 +${next.affection - state.affection}`].filter(Boolean).join(' · ');
}

function feed(state: Care, id: FoodId, epoch: number, submit: Submit, onSuccess?: () => void) {
  return submit(() => window.pet.feedFood(id, state.revision, epoch), `已喂一个${foods[id].name}。`, onSuccess);
}

export function Backpack({ state, gameBusy, busy, submit, epoch }: Props) {
  const stocked = foodIds.filter((id) => state.inventory[id] > 0);
  return h('section', { className: 'backpack', 'aria-label': '背包食物' },
    stocked.length === 0 && h('p', { className: 'journal-empty' }, '背包里还没有食物。'),
    stocked.map((id) => {
      const unavailable = foodUnavailable(state, id, gameBusy);
      const detailId = id === 'bread' ? 'bread-effect' : `effect-${id}`;
      return h('div', { className: 'bread-row', key: id },
        h('img', { src: foodArt[id].icon, alt: '', width: 48, height: 48 }),
        h('div', { className: 'bread-description' },
          h('strong', null, `${foods[id].name} × ${state.inventory[id]}`),
          h('p', { id: detailId }, unavailable ?? feedPreview(state, id)),
        ),
        h('button', { type: 'button', disabled: busy || Boolean(unavailable), 'aria-describedby': detailId,
          'aria-label': id === 'bread' ? '喂给渚' : `喂给渚：${foods[id].name}`,
          onClick: () => { void feed(state, id, epoch, submit); } }, '喂给渚'),
      );
    }),
    canClaimBread(state) && h('button', { type: 'button', disabled: busy, className: 'emergency-bread',
      onClick: () => { void submit(() => window.pet.claimBread(state.revision, epoch), '已领取一个应急小面包。'); } }, '领取应急小面包'),
  );
}

export type Purchase = { id: FoodId; quantity: number };
export type Quantities = Record<FoodId, string>;

export function SnackShop({ state, gameBusy, busy, submit, epoch, quantities, setQuantity, purchase, setPurchase }: Props & {
  quantities: Quantities;
  setQuantity(id: FoodId, value: string): void;
  purchase?: Purchase;
  setPurchase(purchase?: Purchase): void;
}) {
  const feedReason = purchase && foodUnavailable(state, purchase.id, gameBusy);

  return h('section', { className: 'snack-shop', 'aria-label': '零食店' },
    purchase && h('div', { className: 'shop-receipt', id: 'shop-receipt', tabIndex: -1 },
      h('p', { role: 'status' }, `${foods[purchase.id].name} ×${purchase.quantity} 已放入背包。`),
      h('button', { type: 'button', disabled: busy || Boolean(feedReason),
        'aria-describedby': feedReason ? 'quick-feed-reason' : undefined,
        onClick: () => { void feed(state, purchase.id, epoch, submit, () => setPurchase(undefined)); } }, '现在喂给她'),
      feedReason && h('p', { id: 'quick-feed-reason' }, feedReason),
    ),
    foodIds.map((id) => {
      const { name, price } = foods[id];
      const quantity = Number(quantities[id]);
      const total = price * quantity;
      const unavailable = purchaseUnavailable(state, id, quantity);
      const quote = `quote-${id}`;
      return h('article', { className: 'shop-product', key: id, 'aria-labelledby': `product-${id}` },
        h('div', { className: 'shop-product-summary' },
          h('img', { src: foodArt[id].icon, alt: '', width: 48, height: 48 }),
          h('div', null,
            h('h2', { id: `product-${id}` }, name),
            h('p', null, `${price} 币 / 个 · 背包 ${state.inventory[id]} 个`),
            h('p', null, effects(id)),
          ),
        ),
        h('div', { className: 'shop-purchase' },
          h('label', null, '数量', h('input', { type: 'number', min: 1, step: 1, value: quantities[id], disabled: busy,
            'aria-label': `${name}数量`, 'aria-describedby': quote,
            onChange: (event: ChangeEvent<HTMLInputElement>) => {
              const value = event.currentTarget.value;
              setQuantity(id, value);
            },
          })),
          h('button', { type: 'button', disabled: busy || Boolean(unavailable), 'aria-describedby': quote,
            onClick: () => {
              setPurchase(undefined);
              void submit(() => window.pet.buyFood(id, quantity, state.revision, epoch), '', () => setPurchase({ id, quantity }));
            },
          }, Number.isSafeInteger(total) && total > 0 ? `花 ${total} 币购买` : '购买'),
        ),
        h('p', { className: 'shop-quote', id: quote }, unavailable ?? `购买后剩 ${state.coins - total} 币`),
      );
    }),
  );
}
