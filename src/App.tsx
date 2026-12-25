import React from 'react';
import { AppProvider, useAppStore } from './store/useAppStore';
import { TabBar } from './components/layout/TabBar';
import { FloatingStatusPill } from './components/layout/FloatingStatusPill';
import { TodayTab } from './screens/TodayTab';
import { WardrobeTab } from './screens/WardrobeTab';
import { StylistTab } from './screens/StylistTab';
import { OutfitsTab } from './screens/OutfitsTab';
import { ProfileTab } from './screens/ProfileTab';
import { OutfitDetailScreen } from './components/outfits/OutfitDetailScreen';
import { ItemDetailScreen } from './components/wardrobe/ItemDetailScreen';
import { OutfitBuilderModal } from './components/outfits/OutfitBuilderModal';
import { LookCompleteSheet } from './components/modules/LookCompleteSheet';

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab } = useAppStore();

  return (
    <div className="app-shell">
      <FloatingStatusPill />

      {/* Keep-Alive-Tabs: Chat-Verlauf, Filter und Scroll-Position bleiben erhalten */}
      <main
        className="flex-1 min-h-0 relative overflow-hidden"
        style={{ paddingTop: 'max(8px, var(--safe-top))' }}
      >
        <div className={`h-full ${activeTab === 'today' ? 'block' : 'hidden'}`}>
          <TodayTab />
        </div>
        <div className={`h-full ${activeTab === 'wardrobe' ? 'block' : 'hidden'}`}>
          <WardrobeTab />
        </div>
        <div className={`h-full ${activeTab === 'stylist' ? 'block' : 'hidden'}`}>
          <StylistTab />
        </div>
        <div className={`h-full ${activeTab === 'outfits' ? 'block' : 'hidden'}`}>
          <OutfitsTab />
        </div>
        <div className={`h-full ${activeTab === 'profile' ? 'block' : 'hidden'}`}>
          <ProfileTab />
        </div>
      </main>

      {/* Feste 5-Tab-Bar (Apple-HIG-Maximum, kein Fake-+ Button) */}
      <TabBar activeTab={activeTab} onSelect={setActiveTab} />

      {/* Push Screens & Sheets (max. 3 Ebenen) */}
      <OutfitDetailScreen />
      <ItemDetailScreen />
      <OutfitBuilderModal />
      <LookCompleteSheet />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
};

export default App;
