import { FocusCard } from './FocusCard';
import { WeeklyPriorityBlock } from './WeeklyPriorityBlock';
import { FavoriteShortcutsBlock } from './FavoriteShortcutsBlock';
import { OpportunitiesBlock } from './OpportunitiesBlock';

export default function FocusScreen() {
  return (
    <div className="flex h-full flex-col overflow-y-auto p-6">
      <div className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight text-text">Agenda de foco</h2>
        <p className="mt-1 text-xs text-text-muted">O que importa agora e o que continua evoluindo em paralelo.</p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 gap-5">
          <FocusCard lane="A" mode="now" />
          <OpportunitiesBlock />
        </div>
        <div className="grid min-w-0 gap-5">
          <FocusCard lane="B" mode="parallel" />
          <WeeklyPriorityBlock />
          <FavoriteShortcutsBlock />
        </div>
      </div>
    </div>
  );
}
