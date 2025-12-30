export const GAME_CONFIG = {
  CLAW_SPEED: 4,
  CLAW_DROP_SPEED: 8,
  CLAW_LIFT_SPEED: 5,
  ITEM_SIZE: 85,
  POT_SIZE: 450,
  GRAVITY: 0.5,
  THROW_FORCE: 15,
};

// --- 1. 海底捞 (Haidilao) ---
// 假设你把图存到了 public/assets/haidilao/...
export const HAIDILAO_ASSETS = {
  potUrl: '/assets/haidilao/pot.png', 
  ingredients: [
    { name: 'Shrimp', url: '/assets/haidilao/shrimp.png' },
    { name: 'Meat', url: '/assets/haidilao/meat.png' },
    { name: 'Meat', url: '/assets/haidilao/veggie.png' },
  ]
};

// --- 2. 瑞幸 (Luckin) ---
export const LUCKIN_ASSETS = {
  potUrl: '/assets/luckin/pot.png',
  ingredients: [
    { name: 'Coffee Bean', url: '/assets/luckin/bean.png' },
    { name: 'Ice Cube', url: '/assets/luckin/ice.png' },
    { name: 'Coconut', url: '/assets/luckin/coconut.png' },
    { name: 'Coupon', url: '/assets/luckin/coupon.png' },
  ]
};

// --- 3. 霸王茶姬 (Chagee) ---
export const CHAGEE_ASSETS = {
  potUrl: '/assets/chagee/pot.png',
  ingredients: [
    { name: 'Tea Leaf', url: '/assets/chagee/leaf.png' },
    { name: 'Flower', url: '/assets/chagee/flower.png' },
    { name: 'Milk', url: '/assets/chagee/milk.png' },
  ]
};

// 默认导出
export const POT_IMAGE_URL = HAIDILAO_ASSETS.potUrl;
export const INGREDIENTS_DATA = HAIDILAO_ASSETS.ingredients;