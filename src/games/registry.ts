export type GameId = 'chess' | 'snakes-and-ladders' | 'uno'

export interface GameCatalogEntry {
  id: GameId
  title: string
  subtitle: string
  status: 'active' | 'coming-soon'
  badge?: string
  tags: string[]
  accent: 'emerald' | 'amber' | 'rose'
}

export const GAMES_CATALOG: readonly GameCatalogEntry[] = [
  {
    id: 'chess',
    title: 'شطرنج تاکتیکی',
    subtitle: 'Tactical Chess',
    status: 'active',
    badge: 'فعال',
    tags: ['آنلاین • هوش مصنوعی • دو نفره', 'کلاسیک • مه جنگ • کارتی'],
    accent: 'emerald',
  },
  {
    id: 'snakes-and-ladders',
    title: 'مار و پله تاکتیکی',
    subtitle: 'Snakes & Ladders',
    status: 'active',
    badge: 'فعال',
    tags: ['آنلاین ۲ تا ۴ نفره • هوش مصنوعی • محلی', 'کلاسیک • تاکتیکی'],
    accent: 'amber',
  },
  {
    id: 'uno',
    title: 'اونو آرنا',
    subtitle: 'UNO Arena',
    status: 'active',
    badge: 'فعال',
    tags: ['آنلاین ۲ تا ۶ نفره • هوش مصنوعی • محلی', 'کلاسیک • بی‌رحم • پرش سرعتی'],
    accent: 'rose',
  },
] as const
