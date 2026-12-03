export type ProfileId = 'minh' | 'lan';
export type ViewMode = 'today' | 'sevenDays' | 'week';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner';
export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';
export interface Ingredient { name: string; quantity: number; unit: string }
export interface Dish {
  id: string; name: string; price: number; slots: MealSlot[];
  ingredients: Ingredient[]; tags: string[]; artwork: 'porridge' | 'tofu' | 'egg' | 'rice' | 'oats' | 'vegetables';
}
export interface Meal { id: string; date: string; slot: MealSlot; dishId: string; completed: boolean }
export interface Transaction { id: string; name: string; amount: number; date: string; category: 'food' | 'drink' | 'transport' | 'shopping'; time: string }
export interface RecurringExpense {
  id: string; name: string; amount: number; dueDate: string; category: 'home' | 'internet' | 'drink';
  cadence: string; optional: boolean; evidence: { date: string; amount: number; name: string }[];
}
export interface CashflowItem { id: string; name: string; amount: number; date: string; kind: 'income' | 'essential' | 'flexible' | 'purchase' }
export interface Preferences { likedIngredients: string[]; avoidedIngredients: string[] }
export interface DashboardSnapshot {
  profile: { id: ProfileId; name: string; caption: string; avatar: string; balance: number };
  today: string; reserve: number; spendingLimit: number; remainingEssentials: number;
  goal: { name: string; target: number; saved: number; monthlySaving: number };
  catalog: Dish[];
  meals: Meal[]; transactions: Transaction[]; recurring: RecurringExpense[];
  cashflow: CashflowItem[]; preferences: Preferences;
}
export interface ScenarioControls { reduction: number; delayPurchase: boolean; salaryDelay: number }
export interface ProfileState {
  snapshot: DashboardSnapshot; preferences: Preferences; mealOverrides: Record<string, string>;
  balanceTrial: boolean; controls: ScenarioControls;
}
export interface DashboardState {
  profiles: Record<ProfileId, ProfileState>; activeProfile: ProfileId; view: ViewMode; selectedDate: string;
}
export type DashboardAction =
  | { type: 'profile'; profileId: ProfileId }
  | { type: 'view'; view: ViewMode }
  | { type: 'date'; date: string }
  | { type: 'balance'; active: boolean }
  | { type: 'scenario'; changes: Partial<ScenarioControls> }
  | { type: 'preferences'; preferences: Preferences }
  | { type: 'swap'; mealId: string; dishId: string }
  | { type: 'replan'; overrides: Record<string, string> };
export interface DashboardRepository {
  loadProfiles(): Promise<Record<ProfileId, DashboardSnapshot>>;
}
