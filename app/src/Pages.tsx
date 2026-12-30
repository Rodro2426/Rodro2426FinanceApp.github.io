// The full pages shown over the tabs (setUI({ page })). Loaded right after the first screen (ui/later.tsx).
import type { UI } from './lib/types';
import { PageSafety } from './ui/PageSafety';
import { PocketManager } from './screens/PocketManager';
import { FixedPage } from './screens/Calendar';
import Investments from './screens/Investments';
import ReportPage, { ReportsIndex } from './screens/Reports';
import CategoriesPage, { FolderRoute } from './screens/Categories';
import TagsPage from './screens/Tags';
import CheckupPage from './screens/Checkup';
import { TrophiesPage } from './ui/Streak';
import { PersonPage, TripPage } from './screens/Social';
import { DmPage, TripChatPage, TripStatsPage } from './screens/TripExtras';
import AutofillPage from './screens/AutofillPage';
import BlockStore from './screens/BlockStore';
import { type Screen } from './ui/blockCatalog';

export default function Pages({ page }: { page: NonNullable<UI['page']> }) {
  const tripUnder = page.match(/^(?:trip|tripchat|tripstats):(.+)$/)?.[1] ?? null;
  return (
    <>
      {page === 'investments' && <Investments />}
      {/* The list stays drawn under the report you open, so going back slides onto it. */}
      {(page === 'reports' || page.startsWith('report:')) && <ReportsIndex />}
      {page === 'categories' && <CategoriesPage />}
      {page.startsWith('folder:') && <FolderRoute key={page} id={page.slice(7)} />}
      {page === 'tags' && <TagsPage />}
      {page === 'checkup' && <CheckupPage />}
      {page === 'fixed' && <FixedPage />}
      {page === 'autofill' && <AutofillPage />}
      {page.startsWith('blocks:') && <BlockStore key={page} page={page.split(':')[1] as Screen} open={page.split(':').slice(2).join(':') || undefined} />}
      {page === 'trophies' && <TrophiesPage />}
      {page.startsWith('pockets:') && <PocketManager id={page.slice(8)} />}
      {page.startsWith('report:') && <ReportPage key={page} id={page.slice(7)} />}
      {/* A trip stays drawn under its chat and its spending, so going back (button or swipe) lands on it at once
          instead of showing Friends & trips for a moment while it comes back. */}
      {tripUnder && <PageSafety key={tripUnder}><TripPage key={tripUnder} id={tripUnder} /></PageSafety>}
      {page.startsWith('tripstats:') && <PageSafety key={page}><TripStatsPage id={page.slice(10)} /></PageSafety>}
      {page.startsWith('tripchat:') && <PageSafety key={page}><TripChatPage id={page.slice(9)} /></PageSafety>}
      {page.startsWith('dm:') && <PageSafety key={page}><DmPage uid={page.slice(3)} /></PageSafety>}
      {page.startsWith('person:') && <PageSafety key={page}><PersonPage k={page.slice(7)} /></PageSafety>}
    </>
  );
}
